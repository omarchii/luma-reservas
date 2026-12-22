import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import { cashMovement, payment, sale } from '@/db/schema';
import { armarLista, buscarVentas, comprasDeAlumna, diasDeCaja, ventasDelDia, type DiaDeCaja } from '@/lib/caja/dia';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { venderPaquete } from '@/lib/equipo/ventas';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { pagoEnLineaPagadoDePrueba, ventaAbiertaDePrueba, ventaConTraspasoDePrueba, ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

/* Las ventas de un día, los días de antes, buscar, la venta abierta y las compras de una alumna (3c, S1; D1, D2, D16). */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00');
const { conCambioEnMedio } = overlapTools(() => ctx);

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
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
