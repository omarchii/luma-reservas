import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tx } from '@/db';
import { booking, classSession, packageType, payment, paymentHold, receipt, sale, saleLine, student, studentPackage, user } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { moveClass } from '@/lib/booking/class-move';
import { inBookingTx } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { consultarVencido } from '@/lib/compra/consultar';
import { empezarCompra, type PedidoCompra } from '@/lib/compra/empezar';
import { cerrarLugarTx } from '@/lib/compra/lugar';
import { avisarCompraTx } from '@/lib/compra/reservar';
import type * as Reservar from '@/lib/compra/reservar';
import { revisarCompra } from '@/lib/compra/revisar';
import type { Equipo } from '@/lib/equipo/acceso';
import { crearPaquete, eliminarPaquete } from '@/lib/equipo/paquetes';
import { VENDIDO_MIENTRAS } from '@/lib/panel/ajustes/paquetes';
import type * as Conductores from '@/lib/pagos/conductores';
import { runPagosTick } from '@/lib/pagos/reloj';
import type { EstadoCobro } from '@/lib/pagos/tipos';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { cobroEs } from '../helpers/avisos';
import { compraDePrueba, pagarCompraDePrueba, tipoDe, type CompraDePrueba } from '../helpers/compra';
import { makeEquipo } from '../helpers/equipo';
import { nuevoConductorFalso, type ConductorFalso } from '../helpers/pagos-falso';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/*
 * Spec 3b §17, los casos que cruzan tareas, de verdad en Postgres: 5 (con `revisarCompra`, K3), 14 (segunda mitad), 21, y
 * los que pidieron las revisiones: `lugares` y `seguimiento` del reloj de pagos contra un aviso pagado (N2), dos
 * `consultarVencido` a la vez (K2, cuarta vuelta) y el orden de candados de los caminos que cierran un lugar (N1).
 * Cada caso usa su propia clase y sus propias alumnas. Los pasos del reloj (`runPagosTick`) recorren toda la base: lo que
 * dejaron los casos anteriores lo cierran sin que importe (la pasarela falsa contesta «no existe» a toda referencia ajena).
 */
// Para ver qué aviso pide la entrega: `avisarCompraTx` envuelto en un vi.fn (con `vi.spyOn` sobre el módulo no se puede:
// sus exportaciones no se pueden redefinir). Sigue haciendo lo real.
vi.mock('@/lib/compra/reservar', async (importOriginal) => {
  const real = await importOriginal<typeof Reservar>();
  return { ...real, avisarCompraTx: vi.fn(real.avisarCompraTx) };
});
// El reloj de pagos toma su pasarela de `conductorDe`: aquí, la falsa de cada caso.
const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  return { ...real, conductorDe: vi.fn((_db: unknown, proveedor: string) => (proveedor === 'simulado' ? h.conductor : null)) };
});
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let pasarela: ConductorFalso;
beforeAll(async () => {
  // Inventada aquí: la llave del simulado nunca va en un archivo de configuración del repo.
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
beforeEach(() => {
  pasarela = nuevoConductorFalso();
  h.conductor = pasarela;
  // Los caminos que no confirman una cancelación lo dicen con `console.error`: aquí es lo esperado.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  vi.mocked(console.error).mockRestore();
  await ctx.closeExtras();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await ctx?.stop();
});
const { conCambioEnMedio, overlap } = overlapTools(() => ctx);
const NOW = at('2026-11-23', '10:00');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);
const R = (i: number) => studio.reformers[i].id;

/** Ana con una compra en línea a medias en esa clase: su lugar apartado en R5 (vence a los 10 minutos) y su pago pendiente con referencia. */
async function preparar(dia: string, hora = '08:00') {
  const ana = await makeStudent(ctx.db, 'Ana');
  const clase = await makeClass(ctx.db, studio, dia, hora);
  const c = (await compraDePrueba(ctx.db, { studentId: ana, classId: clase, reformerId: R(4), now: NOW })) as CompraDePrueba & { paymentId: string };
  /** El aviso `cobro.pagado` confirmado por la pasarela (G1, revisión del plan, hallazgo 5), en otra conexión. */
  const pagar = (cobradoEn = min(2), now = min(2)) => pagarCompraDePrueba(ctx.newDb(), c, cobradoEn, now);
  return { ana, clase, c, pagar };
}
/** Llena esos reformers de la clase con alumnas que reservan con su paquete. */
async function ocupar(clase: string, indices: number[]) {
  for (const i of indices) {
    const id = await makeStudent(ctx.db, `Llena ${i + 1}`);
    await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    await book(ctx.db, alumna(id), { studentId: id, classId: clase, reformerId: R(i) }, NOW);
  }
}
/** Lo que contesta la pasarela por esta compra; a cualquier otra referencia, «no existe» (lo de los casos anteriores). */
function pasarelaDice(c: { referencia: string | null }, estado: EstadoCobro) {
  pasarela.consultarCobro.mockImplementation(async (p) =>
    p.referencia === c.referencia ? estado : cobroEs({ estado: 'no_existe', moneda: null }),
  );
}
const cobroPagado = (c: CompraDePrueba, cobradoEn: Date) =>
  cobroEs({ estado: 'pagado', referencia: c.referencia, montoCents: c.totalCents, cobradoEn, detalle: { marca: 'visa', ultimos4: '4242' } });
const cobroPendiente = (c: CompraDePrueba) => cobroEs({ estado: 'pendiente', referencia: c.referencia });
const reservasDe = (studentId: string, clase: string) =>
  ctx.db.select({ reformerId: booking.reformerId, status: booking.status }).from(booking).where(and(eq(booking.studentId, studentId), eq(booking.classId, clase)));
const paquetesDe = (studentId: string) => ctx.db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, studentId));
const recibosDePago = (saleId: string) =>
  ctx.db.select({ number: receipt.number }).from(receipt).where(and(eq(receipt.saleId, saleId), eq(receipt.kind, 'pago')));
const lugarDe = async (id: string) => (await ctx.db.select().from(paymentHold).where(eq(paymentHold.id, id)))[0];
const pagoDe = async (id: string) =>
  (await ctx.db.select({ status: payment.status, gatewayState: payment.gatewayState }).from(payment).where(eq(payment.id, id)))[0];
/** Un pago que venció con su cobro sin confirmar (lo deja así un `cancelarCobroDe` sin respuesta), en una venta vencida. */
async function vencerSinConfirmar(c: CompraDePrueba & { paymentId: string }, cuando: Date) {
  await ctx.db.update(sale).set({ status: 'vencida', closedAt: cuando }).where(eq(sale.id, c.saleId));
  await ctx.db.update(payment).set({ status: 'vencido', closedAt: cuando, gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId));
}

describe('caso 5: el aviso y la consulta de la pantalla (`revisarCompra`, K3) a la vez', () => {
  it.each([
    ['primero el aviso', '08:00', false],
    ['primero la consulta de la pantalla', '18:00', true],
  ])('%s: un paquete, una reserva, un folio y un recibo', async (_orden, hora, consultaPrimero) => {
    const { ana, clase, c, pagar } = await preparar('2026-11-24', hora);
    pasarelaDice(c, cobroPagado(c, min(2)));
    // La consulta gana el turno (`checked_at` vacío), pregunta y aplica con `aplicarConsulta` (id `consulta:<pago>`).
    const revisar = () => revisarCompra(ctx.newDb(), ana, c.saleId, min(2), { conductor: pasarela });
    const ops: (() => Promise<unknown>)[] = consultaPrimero ? [revisar, () => pagar()] : [() => pagar(), revisar];
    const r = await overlap<unknown>(holdStudent(ana), ops, { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await reservasDe(ana, clase)).toEqual([{ reformerId: R(4), status: 'reservada' }]);
    // Un recibo de pago, y con él un solo folio.
    expect(await recibosDePago(c.saleId)).toEqual([{ number: expect.any(Number) }]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'usado' });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pagado' });
  });
});

describe('caso 14, segunda mitad: el lugar se cerró y otra tomó el reformer antes de que llegara el pago', () => {
  it('paquete sí, reserva no, y el aviso que toca es «compra_sin_lugar»', async () => {
    const { ana, clase, c, pagar } = await preparar('2026-11-25');
    await ocupar(clase, [0, 1, 2, 3]); // queda libre solo R5, el suyo
    // El lugar se cierra por tiempo, como lo hacen el paso `lugares` (N2) o la red `apartados` del reloj de reservas.
    expect(await inBookingTx(ctx.db, (tx) => cerrarLugarTx(tx, c.holdId!, { status: 'vencido', reason: 'tiempo', ofrecer: true }, min(12)))).toBe(true);
    const bea = await makeStudent(ctx.db, 'Bea');
    await grantPackage(ctx.db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const reservaBea = () => book(ctx.newDb(), alumna(bea), { studentId: bea, classId: clase }, min(12));
    const aviso = vi.mocked(avisarCompraTx);
    aviso.mockClear();
    // Bea reserva y después llega el pago, cobrado a los 5 minutos (antes de que el lugar venciera, a los 10).
    const r = await overlap<unknown>(holdClass(clase), [reservaBea, () => pagar(min(5), min(13))], { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    expect(await reservasDe(bea, clase)).toEqual([{ reformerId: R(4), status: 'reservada' }]);
    expect(await reservasDe(ana, clase)).toEqual([]);
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
    expect(aviso).toHaveBeenCalledWith(expect.anything(), { studentId: ana, saleId: c.saleId, cual: 'compra_sin_lugar' });
  });
});

describe('caso 21: la clase se mueve mientras paga (spec 3b §5.7)', () => {
  it('si el cambio entra antes que el pago: no queda reservada a la hora nueva; paquete sí y el lugar se soltó por «clase_movida»', async () => {
    const { ana, clase, c, pagar } = await preparar('2026-11-26', '08:00');
    const mover = () => moveClass(ctx.newDb(), SISTEMA, { classId: clase, time: '09:00' }, min(2));
    const r = await overlap<unknown>(holdClass(clase), [mover, () => pagar()], { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    const [cls] = await ctx.db.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, clase));
    expect(cls.startsAt).toEqual(at('2026-11-26', '09:00'));
    expect(await reservasDe(ana, clase)).toEqual([]);
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'soltado', closeReason: 'clase_movida' });
  });

  it('si el pago entra antes que el cambio: reservó a la hora que vio, y el cambio la trata como a cualquier reserva (regla del 2: se queda, con su aviso y cancelar sin costo)', async () => {
    const { ana, clase, c, pagar } = await preparar('2026-11-26', '18:00');
    const mover = () => moveClass(ctx.newDb(), SISTEMA, { classId: clase, time: '19:00' }, min(2));
    const r = await overlap<unknown>(holdClass(clase), [() => pagar(), mover], { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    expect(await reservasDe(ana, clase)).toEqual([{ reformerId: R(4), status: 'reservada' }]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'usado' });
  });
});

describe('el reloj de pagos contra un aviso pagado (N2)', () => {
  // Pagó a las 9:59 de su lugar; el paso `lugares` lo revisa a los 13 minutos (pasada la espera de 2), a la vez que el aviso.
  it('`lugares` y luego el aviso: la pasarela aún decía «pendiente», el lugar vence y el aviso reserva igual (pagó antes de su hora)', async () => {
    const { ana, clase, c, pagar } = await preparar('2026-11-27', '08:00');
    pasarelaDice(c, cobroPendiente(c));
    const tick = () => runPagosTick(ctx.newDb(), min(13));
    const r = await overlap<unknown>(holdClass(clase), [tick, () => pagar(new Date(min(10).getTime() - 1_000), min(13))], { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    expect((r[0] as PromiseFulfilledResult<Record<string, number>>).value.lugares).toBeGreaterThanOrEqual(1);
    expect(await reservasDe(ana, clase)).toEqual([{ reformerId: R(4), status: 'reservada' }]);
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await recibosDePago(c.saleId)).toHaveLength(1);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
  });

  it('el aviso y luego `lugares`: el aviso reserva y usa el lugar; la consulta del reloj (ya «pagado») no entrega otra vez', async () => {
    const { ana, clase, c, pagar } = await preparar('2026-11-27', '18:00');
    const cobradoEn = new Date(min(10).getTime() - 1_000);
    pasarelaDice(c, cobroPagado(c, cobradoEn));
    const tick = () => runPagosTick(ctx.newDb(), min(13));
    const r = await overlap<unknown>(holdClass(clase), [() => pagar(cobradoEn, min(13)), tick], { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    expect((r[1] as PromiseFulfilledResult<Record<string, number>>).value.lugares).not.toBe(-1);
    expect(await reservasDe(ana, clase)).toEqual([{ reformerId: R(4), status: 'reservada' }]);
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await recibosDePago(c.saleId)).toHaveLength(1);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'usado' });
  });

  it.each([
    ['primero el aviso', false],
    ['primero `seguimiento`', true],
  ])('`seguimiento` y el aviso del mismo pago vencido (%s): un paquete y un recibo', async (_orden, seguimientoPrimero) => {
    const ana = await makeStudent(ctx.db, 'Ana');
    // Sin clase: un pago tardío de una venta vencida entrega su paquete (spec 3 §7; caso 25).
    const c = (await compraDePrueba(ctx.db, { studentId: ana, now: NOW })) as CompraDePrueba & { paymentId: string };
    await vencerSinConfirmar(c, min(30));
    pasarelaDice(c, cobroPagado(c, min(29)));
    const tick = () => runPagosTick(ctx.newDb(), min(31));
    const pagar = () => pagarCompraDePrueba(ctx.newDb(), c, min(29), min(31));
    const r = await overlap<unknown>(holdStudent(ana), seguimientoPrimero ? [tick, pagar] : [pagar, tick], { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    const t = r[seguimientoPrimero ? 0 : 1] as PromiseFulfilledResult<Record<string, number>>;
    expect(t.value.seguimiento).not.toBe(-1);
    expect(pasarela.consultarCobro).toHaveBeenCalledWith(expect.objectContaining({ pagoId: c.paymentId }));
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await recibosDePago(c.saleId)).toEqual([{ number: expect.any(Number) }]);
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pagado' });
  });
});

describe('dos `consultarVencido` del mismo pago a la vez (K2, cuarta vuelta: el paso 1 de K2 contra `seguimiento`)', () => {
  // Las dos consultan, ven el cobro vivo y piden cancelarlo; la pasarela confirma a una (true) y a la otra no (false). Las
  // dos respuestas se sueltan en el orden de cada caso: nadie da por cancelado lo que no se confirmó.
  it.each([
    ['el «no» llega primero: la cancelación confirmada quita la marca al final', 'no_primero', 'no_pagado'],
    ['el «sí» llega primero: el «no» vuelve a marcarlo y la marca se queda', 'si_primero', 'sin_respuesta'],
  ] as const)('%s', async (_t, orden, marcaFinal) => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const c = (await compraDePrueba(ctx.db, { studentId: ana, now: NOW })) as CompraDePrueba & { paymentId: string };
    await vencerSinConfirmar(c, min(30));
    pasarelaDice(c, cobroPendiente(c));
    let si!: (v: boolean) => void;
    let no!: (v: boolean) => void;
    const respuestas = [new Promise<boolean>((r) => (si = r)), new Promise<boolean>((r) => (no = r))];
    pasarela.cancelarCobro.mockImplementation(() => respuestas[pasarela.cancelarCobro.mock.calls.length - 1]);
    const consultar = () => consultarVencido(ctx.newDb(), c.paymentId, min(31), { conductor: pasarela });
    const a = consultar();
    const b = consultar();
    await vi.waitFor(() => expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(2), { timeout: 10_000 });
    if (orden === 'no_primero') {
      no(false);
      // Espera a que la del «no» termine (anotó `sin_respuesta`) antes de soltar el «sí».
      await Promise.race([a, b]);
      si(true);
    } else {
      si(true);
      await Promise.race([a, b]);
      no(false);
    }
    const r = await Promise.all([a, b]);
    expect(r.map((x) => x?.tipo).sort()).toEqual(['cancelado', 'sin_confirmar']);
    expect(await pagoDe(c.paymentId)).toEqual({ status: 'vencido', gatewayState: marcaFinal });
  });
});

describe('todo camino que cierra un lugar desde una venta bloquea la clase antes que la venta y la alumna (N1; spec 3 §9)', () => {
  /** Mientras el camino espera la clase, la venta y la alumna siguen libres: si las hubiera bloqueado antes, `nowait` fallaría. */
  async function revisarCandados(ana: string, saleId: string) {
    const q = await ctx.db.execute(sql`select query from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`);
    const esperas = (q.rows as { query: string }[]).map((x) => (x.query.includes('"class_session"') ? 'clase' : x.query));
    const libre = (pedir: (tx: Tx) => Promise<unknown>) =>
      ctx
        .newDb()
        .transaction(pedir)
        .then(
          () => true,
          (e: unknown) => e,
        );
    const ventaLibre = await libre((tx) => tx.select({ id: sale.id }).from(sale).where(eq(sale.id, saleId)).for('update', { noWait: true }));
    const alumnaLibre = await libre((tx) => tx.select({ id: student.id }).from(student).where(eq(student.id, ana)).for('update', { noWait: true }));
    return { esperas, ventaLibre, alumnaLibre };
  }

  // `vencer` del reloj de pagos no cierra lugares (lo hace `lugares`, en la misma vuelta), el reloj no cancela compras y el 3a
  // no tiene un camino de caja que cancele una venta en línea: el camino del reloj que cierra un lugar es `lugares`.
  it('el paso `lugares` del reloj de pagos', async () => {
    const { ana, clase, c } = await preparar('2026-11-28', '08:00');
    pasarelaDice(c, cobroPendiente(c));
    let visto: Awaited<ReturnType<typeof revisarCandados>> | null = null;
    const r = await conCambioEnMedio<unknown>(holdClass(clase), [() => runPagosTick(ctx.newDb(), min(13))], async () => (visto = await revisarCandados(ana, c.saleId)), []);
    expect(visto).toEqual({ esperas: ['clase'], ventaLibre: true, alumnaLibre: true });
    expect(r.map(reason)).toEqual([null]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
  });

  it('`revisarCompra` cuando el lugar llegó a cero y la pasarela dice que no se pagó', async () => {
    const { ana, clase, c } = await preparar('2026-11-28', '18:00');
    pasarelaDice(c, cobroPendiente(c));
    let visto: Awaited<ReturnType<typeof revisarCandados>> | null = null;
    const revisar = () => revisarCompra(ctx.newDb(), ana, c.saleId, min(13), { conductor: pasarela });
    const r = await conCambioEnMedio<unknown>(holdClass(clase), [revisar], async () => (visto = await revisarCandados(ana, c.saleId)), []);
    expect(visto).toEqual({ esperas: ['clase'], ventaLibre: true, alumnaLibre: true });
    expect(r.map(reason)).toEqual([null]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
  });
});

describe('«Eliminar un paquete» del panel contra una compra en línea de ese tipo (pedido por la revisión del 3a para el 3b)', () => {
  /*
   * Cómo bloquea cada lado. `eliminarPaquete`: candado de paquetes, la fila del tipo con `for update`, mira `student_package`
   * y `sale_line`, borra y anota la bitácora (llave a `user`). `empezarCompra` lee el tipo sin candado y lo ata al insertar
   * su `sale_line`: la llave foránea toma `for key share` sobre la fila del tipo, que choca con el `for update` de eliminar.
   * Cada caso crea su paquete (nunca vendido) y su alumna.
   */
  let gerencia: Equipo;
  beforeAll(async () => {
    gerencia = await makeEquipo(ctx.db, 'duena');
  });
  const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
  const valor = (r: PromiseSettledResult<unknown>) => (r.status === 'fulfilled' ? r.value : r.reason);
  async function paqueteNuevo(nombre: string) {
    const { id } = await crearPaquete(ctx.db, gerencia, { nombre, subtitulo: '', precioCents: 100_000, clases: 5, vigenciaDias: 30, recomendado: false }, NOW);
    const [t] = await ctx.db.select({ key: packageType.key }).from(packageType).where(eq(packageType.id, id));
    const tipo = await tipoDe(ctx.db, t.key);
    const pedido: PedidoCompra = { ventaId: randomUUID(), typeId: id, vio: { priceCents: tipo.priceCents, classes: tipo.classes, validityDays: tipo.validityDays } };
    return { id, pedido };
  }
  const existe = async (id: string) => (await ctx.db.select({ id: packageType.id }).from(packageType).where(eq(packageType.id, id))).length === 1;
  const renglonesDe = (typeId: string) => ctx.db.select({ saleId: saleLine.saleId }).from(saleLine).where(eq(saleLine.packageTypeId, typeId));
  const eliminar = (id: string) => () => eliminarPaquete(ctx.newDb(), gerencia, { id }, NOW);

  it('la compra entra primero y aún no termina: eliminar espera su renglón y frena con «Alguien acaba de comprarlo…»; dejada, sigue contando', async () => {
    const p = await paqueteNuevo('Carrera compra primero');
    const ana = await makeStudent(ctx.db, 'Ana');
    // Una compra anterior abierta, sin pago ni lugar: la nueva la cancela al final de su transacción (`bloquearVentas`),
    // ya con su venta y su `sale_line` escritas. Esa venta tomada es el freno que la deja a medias.
    const vieja = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: min(-1), pendiente: null, lugar: null });
    const holdVieja = (tx: Tx) => tx.select({ id: sale.id }).from(sale).where(eq(sale.id, vieja.saleId)).for('update');
    const comprar = () => empezarCompra(ctx.newDb(), ana, p.pedido, NOW, { conductor: pasarela });
    // `inOrder`: eliminar solo llega a esperar si la compra ya tiene el `for key share` del tipo (si no, `overlap` no arma).
    const r = await overlap<unknown>(holdVieja, [comprar, eliminar(p.id)], { inOrder: true });
    expect(valor(r[0])).toEqual({ ok: true, saleId: p.pedido.ventaId, abierta: true });
    expect(motivo(r[1])).toBe(VENDIDO_MIENTRAS);
    expect(await existe(p.id)).toBe(true);
    expect(await renglonesDe(p.id)).toEqual([{ saleId: p.pedido.ventaId }]);
    // El usuario, 2026-12-20: una compra en línea dejada, vencida o cancelada sigue contando; ese tipo solo se deja de vender.
    await ctx.db.update(sale).set({ status: 'vencida', closedAt: min(31) }).where(eq(sale.id, p.pedido.ventaId));
    await expect(eliminar(p.id)()).rejects.toThrow(VENDIDO_MIENTRAS);
    expect(await existe(p.id)).toBe(true);
  });

  it('eliminar entra primero y termina mientras la compra espera a la alumna: la compra no nace («no_se_vende»)', async () => {
    const p = await paqueteNuevo('Carrera eliminar primero');
    const ana = await makeStudent(ctx.db, 'Ana');
    const comprar = () => empezarCompra(ctx.newDb(), ana, p.pedido, NOW, { conductor: pasarela });
    const [r] = await conCambioEnMedio<unknown>(holdStudent(ana), [comprar], eliminar(p.id), []);
    expect(valor(r)).toEqual({ ok: false, motivo: 'no_se_vende' });
    expect(await existe(p.id)).toBe(false);
    expect(await ctx.db.select({ id: sale.id }).from(sale).where(eq(sale.id, p.pedido.ventaId))).toEqual([]);
    expect(await renglonesDe(p.id)).toEqual([]);
  });

  // ERROR DEL CÓDIGO, informado en X1 (2026-12-20): `crearTx` (`src/lib/compra/empezar.ts`) lee el tipo sin candado; con el
  // borrado a medias lo ve todavía, y su `sale_line` espera el borrado y choca con la llave (23503, «Algo salió mal») en vez
  // de dar su clave. No queda ningún renglón huérfano (la llave lo impide). `grantPackageTx` lo resuelve leyendo el tipo con
  // `for key share` (`src/lib/booking/packages.ts`). `it.fails` mientras tanto: cuando se arregle, esta prueba se pone en
  // rojo y se cambia a `it`.
  it.fails('eliminar va a medias (ya borró, falta la bitácora) cuando la compra lee el tipo: la compra espera en su `sale_line` y no nace', async () => {
    const p = await paqueteNuevo('Carrera borrado a medias');
    const ana = await makeStudent(ctx.db, 'Ana');
    // La fila de quien elimina, tomada: `logAudit` (llave a `user`) espera ahí, con el tipo ya borrado y sin terminar.
    const holdGerencia = (tx: Tx) => tx.select({ id: user.id }).from(user).where(eq(user.id, gerencia.id)).for('update');
    const comprar = () => empezarCompra(ctx.newDb(), ana, p.pedido, NOW, { conductor: pasarela });
    const r = await overlap<unknown>(holdGerencia, [eliminar(p.id), comprar], { inOrder: true });
    expect(reason(r[0])).toBeNull();
    expect(valor(r[1])).toEqual({ ok: false, motivo: 'no_se_vende' });
    expect(await existe(p.id)).toBe(false);
    expect(await ctx.db.select({ id: sale.id }).from(sale).where(eq(sale.id, p.pedido.ventaId))).toEqual([]);
    expect(await renglonesDe(p.id)).toEqual([]);
  });
});
