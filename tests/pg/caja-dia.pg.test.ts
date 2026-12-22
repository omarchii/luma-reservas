import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import { booking, cashMovement, freezeRequest, payment, reformer, refund, sale } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { corregirEnTx, corregirPago, correccionSchema } from '@/lib/caja/corregir';
import { armarLista, buscarVentas, comprasDeAlumna, conComoQuedo, diasDeCaja, ventaAbierta, ventaVisible, ventasDelDia, type DiaDeCaja } from '@/lib/caja/dia';
import { CajaError } from '@/lib/caja/errores';
import { NO_VENTA, paqueteDeVenta } from '@/lib/caja/reservas';
import type { LineaCaja } from '@/lib/caja/tipos';
import { emitirReciboDevolucionTx } from '@/lib/dinero/recibo';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { ajustarPaquete, deshacerCambio } from '@/lib/equipo/saldo';
import { venderPaquete } from '@/lib/equipo/ventas';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { pagoEnLineaPagadoDePrueba, ventaAbiertaDePrueba, ventaConTraspasoDePrueba, ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

/* Las ventas de un día, los días de antes, buscar, la venta abierta y las compras de una alumna (3c, S1; D1, D2, D16). */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00');
const { conCambioEnMedio } = overlapTools(() => ctx);

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const vender = async (studentId: string, typeKey: string, cents: number, now: Date, method: 'efectivo' | 'tarjeta' = 'efectivo') =>
  venderPaquete(ctx.db, recepcion, { studentId, ventaId: randomUUID(), typeKey, vio: await vioDe(ctx.db, typeKey), pago: { cortesia: false, precioVisto: cents, pagos: [{ method, amountCents: cents }] } }, now);

/** El renglón de esa venta en la lista de su día. */
const ventaAbiertaDeLista = async (saleId: string) => {
  const [s] = await ctx.db.select().from(sale).where(eq(sale.id, saleId));
  return (await armarLista(ctx.db, [s]))[0];
};

describe('las ventas del día (D1, D2, D16)', () => {
  it('a medianoche de Cancún cambia el día: 23:59 es de ayer y 00:00 de hoy', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Medianoche');
    const ayer = await vender(ana, '3', 60000, at('2026-10-05', '23:59'));
    const hoy = await vender(ana, '3', 60000, at('2026-10-06', '00:00'));
    const d5 = await ventasDelDia(ctx.db, gerencia, { dia: '2026-10-05' }, NOW);
    const d6 = await ventasDelDia(ctx.db, gerencia, { dia: '2026-10-06' }, NOW);
    expect(d5.ventas.map((v) => v.saleId)).toEqual([ayer.ventaId]);
    expect(d6.ventas.map((v) => v.saleId)).toEqual([hoy.ventaId]);
    expect(d5.total).toEqual({ cents: 60000, ventas: 1 });
  });

  it('una anulación de otro día resta ese otro día y no cambia el de la venta', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Otro Día');
    const v = await vender(ana, '12', 210000, at('2026-10-07', '12:00'));
    const [p] = await ctx.db.select().from(payment).where(eq(payment.saleId, v.ventaId));
    const now = at('2026-10-08', '09:00');
    await ctx.db.transaction(async (tx) => {
      await tx.update(payment).set({ status: 'anulado', closedAt: now }).where(eq(payment.id, p.id));
      await tx.insert(cashMovement).values({ kind: 'cobro_anulado', method: 'efectivo', amountCents: -210000, paymentId: p.id, saleId: v.ventaId, createdAt: now });
      await tx.update(sale).set({ status: 'anulada', voidedAt: now, voidedBy: gerencia.id, voidKind: 'anulada', voidNote: 'Prueba' }).where(eq(sale.id, v.ventaId));
    });
    const d7 = await ventasDelDia(ctx.db, gerencia, { dia: '2026-10-07' }, NOW);
    const d8 = await ventasDelDia(ctx.db, gerencia, { dia: '2026-10-08' }, NOW);
    expect(d7).toMatchObject({ total: { cents: 210000, ventas: 1 }, ventas: [{ saleId: v.ventaId, estado: 'anulada', tocadaOtroDia: '2026-10-08' }], deOtroDia: [] });
    expect(d8).toMatchObject({ total: { cents: -210000, ventas: 0 }, ventas: [], deOtroDia: [{ saleId: v.ventaId, nombre: 'Ana Otro Día', vendidaEl: '2026-10-07', netoCents: -210000 }] });
  });

  it('una anulación a medianoche: 23:59 todavía resta en el día de la venta y deja 0 ventas; 00:00 ya resta en el siguiente (D1, D2)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Al Filo');
    const anular = async (saleId: string, paymentId: string, now: Date) =>
      ctx.db.transaction(async (tx) => {
        await tx.update(payment).set({ status: 'anulado', closedAt: now }).where(eq(payment.id, paymentId));
        await tx.insert(cashMovement).values({ kind: 'cobro_anulado', method: 'efectivo', amountCents: -210000, paymentId, saleId, createdAt: now });
        await tx.update(sale).set({ status: 'anulada', voidedAt: now, voidedBy: gerencia.id, voidKind: 'anulada', voidNote: 'Prueba' }).where(eq(sale.id, saleId));
      });
    const a = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: at('2026-10-01', '12:00') });
    await anular(a.saleId, a.paymentIds[0], at('2026-10-01', '23:59'));
    const b = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: at('2026-10-03', '12:00') });
    await anular(b.saleId, b.paymentIds[0], at('2026-10-04', '00:00'));
    const dia = (d: string) => ventasDelDia(ctx.db, gerencia, { dia: d }, NOW);
    // El cobro y su anulación del mismo día se cancelan: tampoco salen al cuadrar (D3).
    expect(await dia('2026-10-01')).toMatchObject({ total: { cents: 0, ventas: 0 }, cuadrado: { marcados: 0, de: 0 }, ventas: [{ estado: 'anulada', tocadaOtroDia: null }], deOtroDia: [] });
    expect(await dia('2026-10-02')).toMatchObject({ total: { cents: 0, ventas: 0 }, ventas: [], deOtroDia: [] });
    expect(await dia('2026-10-03')).toMatchObject({ total: { cents: 210000, ventas: 1 }, cuadrado: { de: 1 }, ventas: [{ tocadaOtroDia: '2026-10-04' }] });
    expect(await dia('2026-10-04')).toMatchObject({ total: { cents: -210000, ventas: 0 }, cuadrado: { de: 1 }, ventas: [], deOtroDia: [{ saleId: b.saleId, netoCents: -210000 }] });
  });

  it('una venta cambiada cuenta una vez ese día; cambiada otro día, cada quien en el suyo con su dinero, y el traspaso no suma', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Cambia');
    const diferencia = [{ method: 'terminal' as const, amountCents: 150000 }];
    const [a, b] = [await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: at('2026-09-20', '09:00') }), await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: at('2026-09-21', '09:00') })];
    const a2 = await ventaConTraspasoDePrueba(ctx.db, { viejaId: a.saleId, typeKey: '12', diferencia, now: at('2026-09-20', '10:00') });
    const b2 = await ventaConTraspasoDePrueba(ctx.db, { viejaId: b.saleId, typeKey: '12', diferencia, now: at('2026-09-22', '10:00') });
    const dia = (d: string) => ventasDelDia(ctx.db, gerencia, { dia: d }, NOW);
    expect(await dia('2026-09-20')).toMatchObject({ total: { cents: 210000, ventas: 1 }, ventas: [{ saleId: a2.saleId, estado: 'normal', anticipoCents: 60000, formas: diferencia, pasoA: null, veniaDe: null }, { saleId: a.saleId, estado: 'cambiada', tocadaOtroDia: null }] });
    expect(await dia('2026-09-21')).toMatchObject({ total: { cents: 60000, ventas: 1 }, ventas: [{ saleId: b.saleId, estado: 'cambiada', tocadaOtroDia: '2026-09-22' }], deOtroDia: [] });
    expect(await dia('2026-09-22')).toMatchObject({ total: { cents: 150000, ventas: 1 }, ventas: [{ saleId: b2.saleId }], deOtroDia: [] });
  });

  it('una venta corregida otro día no mueve el total de ninguno de los dos, ni sale como movida; sus movimientos sí se cuadran el día en que se corrige', async () => {
    const [venta, luego] = ['2026-09-28', '2026-09-30'];
    const ana = await makeStudent(ctx.db, 'Ana Corregida Luego');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', conRecibo: true, now: at(venta, '12:00') });
    // Además, una venta de ese otro día: el total no se confunde con lo corregido.
    await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: at(luego, '09:00') });
    const ahora = at(luego, '10:00');
    const { vio } = await ventaAbierta(ctx.db, gerencia, v.saleId, ahora);
    await corregirPago(ctx.db, gerencia, { saleId: v.saleId, correctionId: randomUUID(), pagos: [{ method: 'terminal', amountCents: 200000 }, { method: 'transferencia', amountCents: 10000 }], vio }, ahora);
    const dia = (d: string) => ventasDelDia(ctx.db, gerencia, { dia: d }, NOW);
    expect(await dia(venta)).toMatchObject({ total: { cents: 210000, ventas: 1 }, cuadrado: { marcados: 0, de: 1 }, ventas: [{ saleId: v.saleId, estado: 'corregida', tocadaOtroDia: luego }], deOtroDia: [] });
    // El cobro de la venta de ese día, más el «no se cobró» y los dos cobros nuevos de la corregida.
    expect(await dia(luego)).toMatchObject({ total: { cents: 60000, ventas: 1 }, cuadrado: { marcados: 0, de: 4 }, deOtroDia: [] });
  });

  it('con más ventas hace las mismas consultas: ninguna va por cada venta', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Consultas');
    const cuantas = async (leer: (db: Db) => Promise<unknown>) => {
      const db = ctx.newDb();
      let n = 0;
      (db as unknown as { $client: Pool }).$client.on('connect', (c) => {
        const query = c.query.bind(c) as (...a: unknown[]) => unknown;
        c.query = ((...a: unknown[]) => (n++, query(...a))) as typeof c.query;
      });
      await leer(db);
      return n;
    };
    const lecturas = [
      (db: Db) => ventasDelDia(db, gerencia, { dia: '2026-09-15' }, NOW),
      (db: Db) => buscarVentas(db, gerencia, 'ana consultas', NOW),
      (db: Db) => comprasDeAlumna(db, gerencia, ana, NOW),
    ];
    const medir = async () => [await cuantas(lecturas[0]), await cuantas(lecturas[1]), await cuantas(lecturas[2])];
    await vender(ana, '3', 60000, at('2026-09-15', '09:00'));
    const con1 = await medir();
    expect(Math.min(...con1)).toBeGreaterThan(5); // sí se están contando
    for (let i = 1; i <= 4; i++) await vender(ana, '3', 60000, at('2026-09-15', `1${i}:00`));
    expect((await ventasDelDia(ctx.db, gerencia, { dia: '2026-09-15' }, NOW)).total).toEqual({ cents: 300000, ventas: 5 });
    expect(await medir()).toEqual(con1);
  });

  it('la lista y el total salen de la misma lectura: una venta que entra a la mitad no se cuenta a medias (D16)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Lectura');
    const v = await vender(ana, '3', 60000, at('2026-10-14', '09:00'));
    // La otra transacción tiene la tabla de caja: la lectura ya vio las ventas y espera ahí. En ese momento entra y se guarda otra venta.
    let otra!: Tx;
    const [r] = await conCambioEnMedio<DiaDeCaja>(
      async (tx) => {
        otra = tx;
        await tx.execute(sql`lock table cash_movement in access exclusive mode`);
      },
      [() => ventasDelDia(ctx.newDb(), gerencia, { dia: '2026-10-14' }, NOW)],
      () => ventaDeCajaDePrueba(otra as unknown as Db, { studentId: ana, typeKey: '12', now: at('2026-10-14', '09:01') }),
      [],
    );
    expect(r).toMatchObject({ status: 'fulfilled', value: { ventas: [{ saleId: v.ventaId }], total: { cents: 60000, ventas: 1 } } });
    expect((await ventasDelDia(ctx.db, gerencia, { dia: '2026-10-14' }, NOW)).total).toEqual({ cents: 270000, ventas: 2 });
  });

  it('Recepción ve las de hoy sin total ni cuadre, y ningún otro día; Coach, nada; un día que no llega o mal escrito, no', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Permisos');
    const v = await vender(ana, '3', 60000, NOW, 'tarjeta');
    const r = await ventasDelDia(ctx.db, recepcion, {}, NOW);
    expect(r).toMatchObject({ dia: '2026-11-23', esHoy: true, total: null, cuadrado: null, deOtroDia: null });
    expect(r.ventas.find((x) => x.saleId === v.ventaId)).toMatchObject({ nombre: 'Ana Permisos', que: '3 clases', totalCents: 60000, formas: [{ method: 'terminal', amountCents: 60000 }], anticipoCents: 0, estado: 'normal', hora: '10:00 AM', cobro: recepcion.name, tocadaOtroDia: null });
    await expect(ventasDelDia(ctx.db, recepcion, { dia: '2026-11-22' }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(ventasDelDia(ctx.db, await makeEquipo(ctx.db, 'coach'), {}, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(ventasDelDia(ctx.db, gerencia, { dia: '2026-11-24' }, NOW)).rejects.toThrow('Revisa los datos.');
    await expect(ventasDelDia(ctx.db, gerencia, { dia: '2026-02-30' }, NOW)).rejects.toThrow('Revisa los datos.');
  });

  it('a las 12:00 AM Recepción deja de ver la de las 11:59 PM; el servidor no se la manda ni pidiendo ese día (D16)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Noche');
    const v = await vender(ana, '3', 60000, at('2026-11-19', '23:59'));
    const ve = async (now: Date) => (await ventasDelDia(ctx.db, recepcion, {}, now)).ventas.map((x) => x.saleId);
    expect(await ve(at('2026-11-19', '23:59'))).toEqual([v.ventaId]);
    expect(await ve(at('2026-11-20', '00:00'))).toEqual([]);
    await expect(ventasDelDia(ctx.db, recepcion, { dia: '2026-11-19' }, at('2026-11-20', '00:00'))).rejects.toThrow(SIN_PERMISO);
  });

  it('una venta copiada del 2 sale como las demás: sin quién cobró si no se guardó, con su folio y su día', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Copiada');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', conRecibo: true, now: at('2026-10-09', '18:00') });
    const d = await ventasDelDia(ctx.db, gerencia, { dia: '2026-10-09' }, NOW);
    expect(d.ventas).toEqual([expect.objectContaining({ saleId: v.saleId, cobro: null, folio: v.recibo!.folio, dia: '2026-10-09' })]);
  });

  it('buscar encuentra por nombre sin acentos o por folio, junta por día y pide ver todas', async () => {
    const zoe = await makeStudent(ctx.db, 'Zoé Búsqueda');
    const v = await vender(zoe, '3', 60000, at('2026-10-10', '09:00'));
    await vender(zoe, '3', 60000, at('2026-10-12', '09:00'));
    expect((await buscarVentas(ctx.db, gerencia, 'zoe busq', NOW)).map((d) => [d.dia, d.ventas.length])).toEqual([['2026-10-12', 1], ['2026-10-10', 1]]);
    const { folio } = await ventaAbiertaDeLista(v.ventaId);
    for (const q of [folio!, folio!.toLowerCase()]) expect((await buscarVentas(ctx.db, gerencia, q, NOW)).flatMap((d) => d.ventas.map((x) => x.saleId))).toEqual([v.ventaId]);
    for (const q of ['', '   ', '100%']) expect(await buscarVentas(ctx.db, gerencia, q, NOW)).toEqual([]);
    await expect(buscarVentas(ctx.db, recepcion, 'zoe', NOW)).rejects.toThrow(SIN_PERMISO);
  });

  it('los días de Caja salen de siete en siete, con los que tuvieron ventas o dinero, y dicen si hay más', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Días');
    for (let d = 1; d <= 9; d++) await vender(ana, '3', 60000, at(`2026-09-0${d}`, '12:00'));
    const uno = await diasDeCaja(ctx.db, gerencia, { antesDe: '2026-09-10' }, NOW);
    expect(uno.dias.map((d) => d.dia)).toEqual(['2026-09-09', '2026-09-08', '2026-09-07', '2026-09-06', '2026-09-05', '2026-09-04', '2026-09-03']);
    expect(uno).toMatchObject({ hayMas: true, dias: Array.from({ length: 7 }, () => ({ total: { cents: 60000, ventas: 1 }, cuadrado: { marcados: 0, de: 1 } })) });
    expect(await diasDeCaja(ctx.db, gerencia, { antesDe: '2026-09-03' }, NOW)).toMatchObject({ hayMas: false, dias: [{ dia: '2026-09-02' }, { dia: '2026-09-01' }] });
    await expect(diasDeCaja(ctx.db, recepcion, { antesDe: '2026-09-10' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });

  it('«Sus compras» trae solo las de caja, también las de cortesía; una pagada en línea no sale (F4)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Compras');
    const v = await vender(ana, '3', 60000, at('2026-10-20', '09:00'));
    const regalo = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', cortesia: true, now: at('2026-10-21', '09:00') });
    const enLinea = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 15, now: at('2026-10-22', '09:00'), pendiente: {} });
    await pagoEnLineaPagadoDePrueba(ctx.db, { paymentId: enLinea.paymentId!, now: at('2026-10-22', '09:05') });
    expect((await comprasDeAlumna(ctx.db, gerencia, ana, NOW)).map((x) => x.saleId)).toEqual([regalo.saleId, v.ventaId]);
    await expect(comprasDeAlumna(ctx.db, await makeEquipo(ctx.db, 'recepcion', { permissions: ['caja.hoy'] }), ana, NOW)).rejects.toThrow(SIN_PERMISO);
  });
});

describe('la venta abierta', () => {
  it('trae el recibo, quién cobró, lo reservado y lo que se vio; con una clase usada, no se cambia ni se anula, pero sí se corrige', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Abierta');
    const v = await vender(ana, '12', 210000, NOW);
    const classId = await makeClass(ctx.db, studio, '2026-11-24', '09:00');
    const b = await book(ctx.db, alumna(ana), { studentId: ana, classId }, NOW);
    const [p] = await ctx.db.select().from(payment).where(eq(payment.saleId, v.ventaId));
    const a = await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW);
    expect(a).toMatchObject({
      saleId: v.ventaId, estado: 'normal', cobro: recepcion.name, tocadaOtroDia: null, anticipoDe: null, vieneDeCambio: false, reemplazadaPor: null, corregida: null, anulada: null,
      typeKey: '12', vigenciaDias: 30, vence: '2026-12-23', enFila: false, siguiente: null, regresoSugerido: [{ method: 'efectivo', amountCents: 210000 }], porQueNo: null, usadas: 0,
      puede: { corregir: true, cambiar: true, anular: true, regresar: true, reservar: true },
      vio: { pagos: [p.id], reservas: [b.bookingId], esperas: [] },
    });
    expect(a.recibo).toMatchObject({ tipo: 'pago', folio: a.folio, totalCents: 210000 });
    const [{ numero }] = await ctx.db.select({ numero: reformer.number }).from(booking).innerJoin(reformer, eq(reformer.id, booking.reformerId)).where(eq(booking.id, b.bookingId));
    expect(a.reservas).toEqual([{ bookingId: b.bookingId, classId, cuando: at('2026-11-24', '09:00').toISOString(), coach: 'Gaby', lugar: numero }]);
    // Quien no puede regresar dinero no recibe cómo se regresaría.
    expect(await ventaAbierta(ctx.db, recepcion, v.ventaId, NOW)).toMatchObject({ regresoSugerido: null, puede: { corregir: true, cambiar: false, anular: false, regresar: false, reservar: true } });
    const EMPEZO = at('2026-11-24', '09:10');
    expect(await ventaAbierta(ctx.db, gerencia, v.ventaId, EMPEZO)).toMatchObject({ porQueNo: 'YA_USADO', usadas: 1, puede: { corregir: true, cambiar: false, anular: false, regresar: false } });
    // Al día siguiente, Recepción ya no la corrige; sin «Ver las alumnas» ni «Ver todas», ni la abre.
    expect((await ventaAbierta(ctx.db, recepcion, v.ventaId, EMPEZO)).puede.corregir).toBe(false);
    const soloHoy = await makeEquipo(ctx.db, 'recepcion', { permissions: ['caja.hoy'] });
    await expect(ventaAbierta(ctx.db, soloHoy, v.ventaId, EMPEZO)).rejects.toThrow(SIN_PERMISO);
    expect((await ventaAbierta(ctx.db, soloHoy, v.ventaId, NOW)).correo).toBeNull();
  });

  it('«Cambiar» pide además poder vender, o dar cortesías si es una: es lo que revisa el servidor', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Quién Cambia');
    const pagada = await vender(ana, '12', 210000, NOW);
    const regalo = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', cortesia: true, now: NOW });
    const puedeCambiar = async (permissions: PermissionKey[], saleId: string) => {
      const { puede } = await ventaAbierta(ctx.db, await makeEquipo(ctx.db, 'duena', { permissions: ['caja.ingresos', 'caja.anular', ...permissions] }), saleId, NOW);
      expect(puede.anular).toBe(true);
      return puede.cambiar;
    };
    expect([await puedeCambiar([], pagada.ventaId), await puedeCambiar(['paquetes.vender'], pagada.ventaId), await puedeCambiar(['paquetes.cortesia'], pagada.ventaId)]).toEqual([false, true, false]);
    expect([await puedeCambiar([], regalo.saleId), await puedeCambiar(['paquetes.vender'], regalo.saleId), await puedeCambiar(['paquetes.cortesia'], regalo.saleId)]).toEqual([false, false, true]);
  });

  it('la lista de espera trae su coach y su turno', async () => {
    const [ana, bea] = [await makeStudent(ctx.db, 'Ana Espera'), await makeStudent(ctx.db, 'Bea Antes')];
    await vender(bea, '3', 60000, NOW);
    const v = await vender(ana, '3', 60000, NOW);
    const classId = await makeClass(ctx.db, studio, '2026-11-25', '07:00');
    await fillClass(ctx.db, classId, NOW);
    await joinWaitlist(ctx.db, alumna(bea), { studentId: bea, classId }, NOW);
    const { entryId } = await joinWaitlist(ctx.db, alumna(ana), { studentId: ana, classId }, NOW);
    expect((await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW)).esperas).toEqual([{ entryId, classId, cuando: at('2026-11-25', '07:00').toISOString(), coach: 'Gaby', lugar: 2 }]);
  });

  it('con otro paquete en fila dice cuál empieza hoy si este se anula; el que espera, no', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Fila');
    const primero = await vender(ana, '3', 60000, NOW);
    const segundo = await vender(ana, '12', 210000, NOW);
    const tercero = await vender(ana, '3', 60000, NOW);
    expect(await ventaAbierta(ctx.db, gerencia, primero.ventaId, NOW)).toMatchObject({ enFila: false, siguiente: { que: '12 clases', clases: 12 } });
    // Si se anula el segundo, el tercero pasa a esperar al primero: no empieza hoy.
    expect(await ventaAbierta(ctx.db, gerencia, segundo.ventaId, NOW)).toMatchObject({ enFila: true, siguiente: null });
    expect(await ventaAbierta(ctx.db, gerencia, tercero.ventaId, NOW)).toMatchObject({ enFila: true, siguiente: null });
  });

  it('con una pausa en pie o sin contestar, o ya vencido, no se ofrece cambiar; no sale como motivo y anular sí se puede (D12)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Pausa');
    const v = await vender(ana, '12', 210000, NOW);
    const packageId = (await paqueteDeVenta(ctx.db, v.ventaId))!.id;
    const pausa = { packageId, studentId: ana, reason: 'viaje', decidedAt: NOW };
    await ctx.db.insert(freezeRequest).values({ ...pausa, fromDate: '2026-11-10', toDate: '2026-11-22', status: 'aceptada' }); // ya terminó
    const puede = async (now: Date) => (await ventaAbierta(ctx.db, gerencia, v.ventaId, now)).puede.cambiar;
    expect(await puede(NOW)).toBe(true);
    await ctx.db.insert(freezeRequest).values({ ...pausa, fromDate: '2026-11-28', toDate: '2026-12-02', status: 'aceptada' }); // aún no empieza
    expect(await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW)).toMatchObject({ porQueNo: null, puede: { cambiar: false, anular: true } });
    expect(await puede(at('2026-12-02', '20:00'))).toBe(false); // su último día todavía cuenta
    expect(await puede(at('2026-12-03', '09:00'))).toBe(true);
    // La que pidió y nadie ha contestado también lo apaga.
    const [pedida] = await ctx.db.insert(freezeRequest).values({ packageId, studentId: ana, reason: 'viaje', fromDate: '2026-12-10', toDate: '2026-12-14', status: 'en_revision' }).returning({ id: freezeRequest.id });
    expect(await puede(at('2026-12-03', '09:00'))).toBe(false);
    await ctx.db.update(freezeRequest).set({ status: 'retirada' }).where(eq(freezeRequest.id, pedida.id));
    expect(await puede(at('2026-12-03', '09:00'))).toBe(true);
    // Vence el 23: ese día todavía se cambia; al siguiente ya no, y anular sí.
    expect(await puede(at('2026-12-23', '20:00'))).toBe(true);
    expect(await ventaAbierta(ctx.db, gerencia, v.ventaId, at('2026-12-24', '09:00'))).toMatchObject({ porQueNo: null, puede: { cambiar: false, anular: true } });
  });
});

describe('la venta abierta: lo de la vuelta chica (F1, F3, F7) y quién la ve', () => {
  /** Anula regresando el dinero como lo hará S4: un reembolso hecho, su movimiento y su «D-» por forma. */
  const regresar = (saleId: string, formas: { method: 'efectivo' | 'terminal'; amountCents: number; note: string }[], now: Date) =>
    ctx.db.transaction(async (tx) => {
      for (const f of formas) {
        const [r] = await tx.insert(refund).values({ saleId, method: f.method, amountCents: f.amountCents, status: 'hecho', classesEffect: 'dejar', note: f.note, createdBy: gerencia.id, createdAt: now, doneAt: now }).returning({ id: refund.id });
        await tx.insert(cashMovement).values({ kind: 'devolucion', method: f.method, amountCents: -f.amountCents, refundId: r.id, saleId, createdBy: gerencia.id, createdAt: now });
        await emitirReciboDevolucionTx(tx, r.id, now);
      }
      await tx.update(sale).set({ status: 'anulada', voidedAt: now, voidedBy: gerencia.id, voidKind: 'anulada', voidNote: 'Se arrepintió' }).where(eq(sale.id, saleId));
    });
  const abrir = (saleId: string, e = gerencia, now = NOW) => ventaAbierta(ctx.db, e, saleId, now);
  const corregir = async (saleId: string, pagos: LineaCaja[]) =>
    ctx.db.transaction(async (tx) => corregirEnTx(tx, recepcion, correccionSchema.parse({ saleId, correctionId: randomUUID(), pagos, vio: (await abrir(saleId)).vio }), NOW));

  it('cada devolución dice de quién, cuándo y, solo si pasa de lo que pagó así, por qué fue en otra forma', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Devuelta');
    const luego = at('2026-11-23', '18:05');
    const base = { por: gerencia.name, cuando: luego.toISOString(), de: null };
    const misma = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW });
    await regresar(misma.saleId, [{ method: 'efectivo', amountCents: 60000, note: 'Se arrepintió' }], luego);
    const a = await abrir(misma.saleId, gerencia, luego);
    expect(a.devoluciones).toEqual([{ ...base, refundId: expect.any(String), receiptId: expect.any(String), folio: expect.stringMatching(/^D-/), method: 'efectivo', amountCents: 60000, pago: ['efectivo'], porQue: null }]);
    expect(a).toMatchObject({
      estado: 'anulada', porQueNo: 'YA_ANULADA', regresoSugerido: null, partesDelRegreso: null, puede: { corregir: false, cambiar: false, anular: false, regresar: false, reservar: false },
      anulada: { por: gerencia.name, cuando: luego.toISOString(), nota: 'Se arrepintió', regreso: [{ method: 'efectivo', amountCents: 60000 }], devoluciones: [a.devoluciones[0].folio] },
    });
    const otra = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW });
    await regresar(otra.saleId, [{ method: 'terminal', amountCents: 60000, note: 'No había efectivo' }], luego);
    expect((await abrir(otra.saleId)).devoluciones).toMatchObject([{ ...base, method: 'terminal', pago: ['efectivo'], porQue: 'No había efectivo' }]);
    // Pagó con dos formas y todo se fue en efectivo: el efectivo pasa de lo que pagó así.
    const dos = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW, pagos: [{ method: 'efectivo', amountCents: 20000 }, { method: 'terminal', amountCents: 40000 }] });
    await regresar(dos.saleId, [{ method: 'efectivo', amountCents: 60000, note: 'Lo pidió en efectivo' }], luego);
    expect((await abrir(dos.saleId)).devoluciones).toMatchObject([{ method: 'efectivo', amountCents: 60000, pago: ['efectivo', 'terminal'], porQue: 'Lo pidió en efectivo' }]);
  });

  it('de una venta que viene de un cambio, dice qué parte es de la otra y con su folio vigente; solo se anula regresando', async () => {
    const ana = await makeStudent(ctx.db, 'Ana De Otra');
    const vieja = await vender(ana, '3', 60000, NOW);
    const folioDeAntes = (await abrir(vieja.ventaId)).folio;
    await corregir(vieja.ventaId, [{ method: 'transferencia', amountCents: 60000 }]);
    const corregida = await abrir(vieja.ventaId);
    expect(corregida).toMatchObject({ estado: 'corregida', corregida: { por: recepcion.name, cuando: NOW.toISOString(), folioAnterior: folioDeAntes } });
    expect(corregida.folio).not.toBe(folioDeAntes);
    const n = await ventaConTraspasoDePrueba(ctx.db, { viejaId: vieja.ventaId, typeKey: '12', diferencia: [{ method: 'efectivo', amountCents: 150000 }], now: NOW, por: gerencia.id });
    const a = await abrir(n.saleId);
    expect(a).toMatchObject({ vieneDeCambio: true, anticipoDe: corregida.folio, anticipoCents: 60000, pasoA: null, veniaDe: null, vieneDe: null, puede: { anular: true, regresar: true } });
    expect(a.partesDelRegreso).toEqual([{ method: 'transferencia', amountCents: 60000, de: corregida.folio }, { method: 'efectivo', amountCents: 150000, de: null }]);
    expect(a.regresoSugerido).toEqual([{ method: 'efectivo', amountCents: 150000 }, { method: 'transferencia', amountCents: 60000 }]);
    const sinDevolver = await makeEquipo(ctx.db, 'duena', { permissions: ['caja.ingresos', 'caja.anular', 'paquetes.vender'] });
    expect(await abrir(n.saleId, sinDevolver)).toMatchObject({ regresoSugerido: null, partesDelRegreso: null, puede: { cambiar: true, anular: false, regresar: false } });
    // Cambiada solo de paquete: nadie la perdió.
    expect(await abrir(vieja.ventaId)).toMatchObject({ estado: 'cambiada', pasoA: null, veniaDe: null, vieneDe: null, reemplazadaPor: { saleId: n.saleId, folio: a.folio, por: gerencia.name, cuando: NOW.toISOString(), alumna: null } });
  });

  it('cambiada dos veces, con los dos orígenes corregidos, cada parte sigue diciendo de qué venta entró y en qué forma quedó', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Dos Cambios');
    const primera = await vender(ana, '3', 60000, NOW);
    await corregir(primera.ventaId, [{ method: 'transferencia', amountCents: 60000 }]);
    const segunda = await ventaConTraspasoDePrueba(ctx.db, { viejaId: primera.ventaId, typeKey: '12', diferencia: [{ method: 'efectivo', amountCents: 150000 }], now: NOW, por: gerencia.id });
    const sinCorregir = (await abrir(segunda.saleId)).folio;
    await corregir(segunda.saleId, [{ method: 'terminal', amountCents: 150000 }]);
    // Pasa a otra alumna, sin diferencia: los dos pagos que traía la segunda llegan como traspasos, uno de ellos de un traspaso.
    const tercera = await ventaConTraspasoDePrueba(ctx.db, { viejaId: segunda.saleId, typeKey: '12', diferencia: [], now: NOW, studentId: await makeStudent(ctx.db, 'Karla Tercera'), por: gerencia.id });
    const [folioDePrimera, folioDeSegunda] = [(await abrir(primera.ventaId)).folio, (await abrir(segunda.saleId)).folio];
    expect(folioDeSegunda).not.toBe(sinCorregir);
    const a = await abrir(tercera.saleId);
    expect(a).toMatchObject({ vieneDeCambio: true, anticipoDe: folioDeSegunda, anticipoCents: 210000, formas: [], puede: { corregir: false, anular: true, regresar: true } });
    expect(a.partesDelRegreso).toHaveLength(2);
    expect(a.partesDelRegreso).toEqual(expect.arrayContaining([{ method: 'transferencia', amountCents: 60000, de: folioDePrimera }, { method: 'terminal', amountCents: 150000, de: folioDeSegunda }]));
    expect(a.regresoSugerido).toEqual(expect.arrayContaining([{ method: 'transferencia', amountCents: 60000 }, { method: 'terminal', amountCents: 150000 }]));
  });

  it('pasada a otra alumna, cada una dice el nombre de la otra', async () => {
    const [ana, karla] = [await makeStudent(ctx.db, 'Ana Lucía'), await makeStudent(ctx.db, 'Karla Sosa')];
    const vieja = await vender(ana, '3', 60000, NOW);
    const n = await ventaConTraspasoDePrueba(ctx.db, { viejaId: vieja.ventaId, typeKey: '3', diferencia: [], now: NOW, studentId: karla, por: gerencia.id });
    const [antes, ahora] = [await abrir(vieja.ventaId), await abrir(n.saleId)];
    expect(antes).toMatchObject({ pasoA: ahora.nombre, veniaDe: null, vieneDe: null, reemplazadaPor: { saleId: n.saleId, alumna: ahora.nombre } });
    expect(ahora).toMatchObject({ pasoA: null, veniaDe: antes.nombre, vieneDe: { saleId: vieja.ventaId, nombre: antes.nombre, por: gerencia.name, cuando: NOW.toISOString() }, reemplazadaPor: null });
    expect((await ventasDelDia(ctx.db, recepcion, {}, NOW)).ventas.find((x) => x.saleId === n.saleId)).toMatchObject({ nombre: ahora.nombre, veniaDe: antes.nombre, formas: [], anticipoCents: 60000 });
  });

  it('dice cuántas clases le ajustaron, también si se deshizo, y qué pausa no deja cambiar (F7)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Ajustada');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', conRecibo: true, now: NOW });
    expect(await abrir(v.saleId)).toMatchObject({ ajusteNeto: null, pausa: null });
    const [f] = await ctx.db.insert(freezeRequest).values({ packageId: v.packageId, studentId: ana, reason: 'viaje', fromDate: '2026-12-10', toDate: '2026-12-14', status: 'en_revision' }).returning({ id: freezeRequest.id });
    expect((await abrir(v.saleId)).pausa).toBe('pedida');
    await ctx.db.update(freezeRequest).set({ status: 'aceptada', decidedAt: NOW }).where(eq(freezeRequest.id, f.id));
    expect((await abrir(v.saleId)).pausa).toBe('aceptada');
    await ctx.db.update(freezeRequest).set({ status: 'retirada' }).where(eq(freezeRequest.id, f.id));
    expect((await abrir(v.saleId)).pausa).toBeNull();
    const { adjustmentId } = await ajustarPaquete(ctx.db, gerencia, { studentId: ana, packageId: v.packageId, quedan: 14, motivo: 'salud_viaje' }, NOW);
    expect(await abrir(v.saleId)).toMatchObject({ ajusteNeto: 2, porQueNo: 'CON_AJUSTES', puede: { corregir: true, cambiar: false, anular: false } });
    await deshacerCambio(ctx.db, gerencia, { studentId: ana, adjustmentId }, NOW);
    expect(await abrir(v.saleId)).toMatchObject({ ajusteNeto: 0, porQueNo: 'CON_AJUSTES' });
  });

  it('un error CAMBIO lleva cómo quedó solo a quien la puede ver; a las 12:00 AM, con solo las de hoy, ya no (D16)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Cambió');
    const [tarde, manana] = [at('2026-11-23', '23:59'), at('2026-11-24', '00:00')];
    const v = await vender(ana, '3', 60000, tarde);
    const soloHoy = await makeEquipo(ctx.db, 'recepcion', { permissions: ['caja.hoy'] });
    const con = (e: Equipo, now: Date, err: unknown) => conComoQuedo(ctx.db, e, v.ventaId, now, () => Promise.reject(err)).catch((x: unknown) => x);
    for (const code of ['CAMBIO', 'YA_USADO', 'EN_PAUSA'] as const) expect(await con(soloHoy, tarde, new CajaError(code))).toMatchObject({ code, actual: { saleId: v.ventaId, correo: null } });
    const r = await con(soloHoy, manana, new CajaError('CAMBIO'));
    expect(r).toMatchObject({ message: SIN_PERMISO });
    expect((r as { actual?: unknown }).actual).toBeUndefined();
    // Los demás pasan tal cual, sin volver a leer.
    const [igual, otro] = [new CajaError('SIN_CAMBIOS'), new Error('otra cosa')];
    expect(await con(soloHoy, manana, igual)).toBe(igual);
    expect(await con(soloHoy, manana, otro)).toBe(otro);
    expect(igual.actual).toBeUndefined();
    // La de las 11:59 PM se corrige ese día; un minuto después ya pide «de otros días».
    expect([(await abrir(v.ventaId, recepcion, tarde)).puede.corregir, (await abrir(v.ventaId, recepcion, manana)).puede.corregir]).toEqual([true, false]);
  });

  it('sin permiso no dice si la venta existe; una que no existe, o en línea sin pagar, no se abre', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Existe');
    const deAyer = await vender(ana, '3', 60000, at('2026-11-22', '09:00'));
    const soloHoy = await makeEquipo(ctx.db, 'recepcion', { permissions: ['caja.hoy'] });
    for (const e of [soloHoy, await makeEquipo(ctx.db, 'recepcion', { permissions: ['caja.anular'] })]) {
      for (const id of [deAyer.ventaId, randomUUID(), 'no-es-id']) await expect(ventaVisible(ctx.db, e, id, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    // Con «Ver las alumnas» se abre la de otro día (spec §14).
    expect((await abrir(deAyer.ventaId, recepcion)).saleId).toBe(deAyer.ventaId);
    const enLinea = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 15, now: NOW, pendiente: {} });
    for (const id of [randomUUID(), 'no-es-id', enLinea.saleId]) await expect(abrir(id)).rejects.toThrow(NO_VENTA);
    // Quien solo ve las de hoy no se entera de que hay una compra en línea de hoy sin pagar: se le contesta como con una que no existe.
    for (const estado of ['abierta', 'vencida', 'cancelada'] as const) {
      const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 15, now: NOW, pendiente: {} });
      if (estado !== 'abierta') {
        await ctx.db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, v.paymentId!));
        await ctx.db.update(sale).set({ status: estado, closedAt: NOW }).where(eq(sale.id, v.saleId));
      }
      await expect(ventaVisible(ctx.db, soloHoy, v.saleId, NOW), estado).rejects.toThrow(SIN_PERMISO);
      await expect(ventaVisible(ctx.db, gerencia, v.saleId, NOW), estado).rejects.toThrow(NO_VENTA);
    }
  });
});
