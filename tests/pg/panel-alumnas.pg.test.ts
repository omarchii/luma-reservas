import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { booking, classSession, packageSale, packageSalePayment, packageType, student, studentPackage } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import type { Equipo } from '@/lib/equipo/acceso';
import { CorreoExisteError, darDeAlta, datosSchema } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { CAMBIO_DESPUES, CLASE_CANCELADA, ajustarPaquete, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { PRECIO_CAMBIO, venderPaquete } from '@/lib/equipo/ventas';
import { CONCURRENT_CHANGE } from '@/lib/errors';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/*
 * Tarea 15 con Postgres real: lo de Alumnas del panel que se encima. Cada caso dice su `hold` (C13): otra conexión toma
 * ese candado, las operaciones se forman detrás y, con `inOrder`, Postgres las deja pasar en el orden del arreglo. Cada
 * caso usa sus propios días y alumnas.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
afterAll(async () => ctx?.stop());

const { overlap, lockWaiters } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });
/** Las altas no tienen fila de alumna que bloquear todavía: se bloquea la tabla para que los dos `insert` se formen. */
const holdStudentTable = (tx: Tx) => tx.execute(sql`lock table student in share row exclusive mode`);

async function withPackage(name: string, typeKey = '12', now = NOW) {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey }, now);
  return { id, pkg };
}
/** Una reserva suya que quedó como falta. */
async function faltaEn(studentId: string, date: string, time: string) {
  const cls = await makeClass(ctx.db, studio, date, time);
  const b = (await book(ctx.db, alumna(studentId), { studentId, classId: cls }, NOW)).bookingId;
  await ctx.db.update(booking).set({ status: 'falta' }).where(eq(booking.id, b));
  return { cls, b };
}

const precioDe = async (typeKey: string) => (await ctx.db.select({ p: packageType.priceCents }).from(packageType).where(eq(packageType.key, typeKey)))[0].p;
const ponerPrecio = (typeKey: string, cents: number) => ctx.db.update(packageType).set({ priceCents: cents }).where(eq(packageType.key, typeKey));

/**
 * Como `overlap` con `inOrder`, pero con un cambio en medio: otra conexión toma el candado, `antes` se forman detrás
 * (cada una ya leyó lo que lee antes del candado), luego corre `cambio` (en su propia conexión, sin esperar), luego se
 * forman `despues`, y solo entonces se suelta el candado.
 */
async function conCambioEnMedio<T>(
  hold: (tx: Tx) => Promise<unknown>,
  antes: (() => Promise<T>)[],
  cambio: () => Promise<unknown>,
  despues: (() => Promise<T>)[],
): Promise<PromiseSettledResult<T>[]> {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let held!: () => void;
  const holding = new Promise<void>((r) => (held = r));
  const holder = ctx.newDb().transaction(async (tx) => {
    await hold(tx);
    held();
    await gate;
  });
  await holding;
  const runs: Promise<PromiseSettledResult<T>>[] = [];
  const launch = (op: () => Promise<T>) =>
    runs.push(
      op().then(
        (value) => ({ status: 'fulfilled', value }) as const,
        (err: unknown) => ({ status: 'rejected', reason: err }) as const,
      ),
    );
  try {
    for (const op of antes) {
      launch(op);
      await lockWaiters(runs.length);
    }
    await cambio();
    for (const op of despues) {
      launch(op);
      await lockWaiters(runs.length);
    }
  } finally {
    release();
    await holder;
  }
  return Promise.all(runs);
}

describe('Alumnas del panel con Postgres real', () => {
  it('1. dos devoluciones de la misma clase a la vez: una entra, la otra «Esa clase ya se le devolvió.»; el saldo sube 1', async () => {
    const s = await withPackage('Devuelta dos veces');
    const { cls, b } = await faltaEn(s.id, '2026-11-25', '08:00');
    const antes = await balanceOf(ctx.db, s.pkg);
    const devolver = () => devolverClase(ctx.newDb(), recepcion, { studentId: s.id, bookingId: b, motivo: 'se_enfermo' }, NOW);
    const r = await overlap<unknown>(holdClass(cls), [devolver, devolver]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(motivo(r.find((x) => x.status === 'rejected')!)).toBe('Esa clase ya se le devolvió.');
    expect(await balanceOf(ctx.db, s.pkg)).toBe(antes + 1);
    expect(await invariantesReservas(ctx.db, s.id, NOW)).toEqual([]);
  });

  it('2. dos altas con el mismo correo a la vez: una entra, la otra «Ese correo ya es de otra alumna.»; una sola fila', async () => {
    const datos = datosSchema.parse({ name: 'Doble', lastName: 'Alta', phone: '9982145531', email: 'doble.alta@correo.mx' });
    const alta = () => darDeAlta(ctx.newDb(), recepcion, { altaId: randomUUID(), datos }, NOW);
    const r = await overlap<unknown>(holdStudentTable, [alta, alta]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const err = reason(r.find((x) => x.status === 'rejected')!);
    expect(err).toBeInstanceOf(CorreoExisteError);
    expect(err).toMatchObject({ code: 'correo_existe' });
    expect(await ctx.db.select().from(student).where(eq(student.email, 'doble.alta@correo.mx'))).toHaveLength(1);
  });

  it('3. «Llegó sin reserva» contra una alumna que toma el último lugar, en los dos órdenes; si la llegada pierde, no queda nada', async () => {
    for (const [primero, date, correo] of [
      ['llegada', '2026-11-29', 'llega.primero@correo.mx'],
      ['alumna', '2026-11-30', 'llega.despues@correo.mx'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, date, '08:00');
      const llena = await fillClass(ctx.db, cls, NOW);
      await cancelBooking(ctx.db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, expected: 'a_tiempo' }, NOW);
      const otra = await withPackage(`Último lugar ${primero}`);
      const nueva = datosSchema.parse({ name: 'Llega', lastName: primero, phone: '9982145532', email: correo });
      const llegar = () =>
        recibirAlumna(ctx.newDb(), recepcion, { classId: cls, alumna: { nueva }, paquete: { ventaId: randomUUID(), typeKey: '12', pago: efectivo(210000) }, llegada: true }, at(date, '08:10'));
      const reservar = () => book(ctx.newDb(), alumna(otra.id), { studentId: otra.id, classId: cls }, at(date, '07:00'));
      const r = await overlap<unknown>(holdClass(cls), primero === 'llegada' ? [llegar, reservar] : [reservar, llegar], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      expect(motivo(r[1]), primero).toMatch(/llena|lugar/);
      const [s] = await ctx.db.select().from(student).where(eq(student.email, correo));
      if (primero === 'llegada') {
        expect(s).toBeDefined();
        expect(await ctx.db.select().from(packageSale).where(eq(packageSale.studentId, s.id))).toHaveLength(1);
      } else {
        expect(s, primero).toBeUndefined(); // ni la alumna nueva ni su venta
      }
    }
  });

  it('4. devolver contra corregir la lista de esa misma clase (C8), en los dos órdenes: nunca devuelta y tomada a la vez', async () => {
    for (const [primero, date] of [
      ['devolver', '2026-11-24'],
      ['lista', '2026-11-26'],
    ] as const) {
      const s = await withPackage(`Lista ${primero}`);
      const { cls, b } = await faltaEn(s.id, date, '08:00');
      await ctx.db.update(classSession).set({ closedAt: at(date, '09:00') }).where(eq(classSession.id, cls));
      const luego = at(date, '10:00');
      const devolver = () => devolverClase(ctx.newDb(), recepcion, { studentId: s.id, bookingId: b, motivo: 'error_nuestro' }, luego);
      const lista = () => markAttendance(ctx.newDb(), { kind: 'equipo', id: gerencia.id }, { bookingId: b, mark: 'llego' }, luego);
      const r = await overlap<unknown>(holdClass(cls), primero === 'devolver' ? [devolver, lista] : [lista, devolver], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      const [bk] = await ctx.db.select().from(booking).where(eq(booking.id, b));
      if (primero === 'devolver') {
        expect(motivo(r[1])).toBe('Esa clase ya se le devolvió.');
        expect(bk.status).toBe('falta');
        expect(await balanceOf(ctx.db, s.pkg)).toBe(12);
      } else {
        expect(motivo(r[1])).toBe('Esa clase no se perdió: no hay nada que devolver.');
        expect(bk.status).toBe('tomada');
        expect(await balanceOf(ctx.db, s.pkg)).toBe(11);
      }
      expect(await invariantesReservas(ctx.db, s.id, luego), primero).toEqual([]);
    }
  });

  it('5. deshacer una devolución contra reservar con esa clase, en los dos órdenes: el saldo nunca queda en −1', async () => {
    for (const [primero, d1, d2] of [
      ['deshacer', '2026-11-25', '2026-11-27'],
      ['reservar', '2026-11-26', '2026-11-28'],
    ] as const) {
      const s = await withPackage(`Deshacer ${primero}`);
      const { b } = await faltaEn(s.id, d1, '10:00');
      await ajustarPaquete(ctx.db, gerencia, { studentId: s.id, packageId: s.pkg, quedan: 0, motivo: 'correccion' }, NOW);
      const { adjustmentId } = await devolverClase(ctx.db, gerencia, { studentId: s.id, bookingId: b, motivo: 'otro' }, NOW);
      expect(await balanceOf(ctx.db, s.pkg)).toBe(1);
      const c2 = await makeClass(ctx.db, studio, d2, '10:00');
      const deshacer = () => deshacerCambio(ctx.newDb(), gerencia, { studentId: s.id, adjustmentId }, NOW);
      const reservar = () => book(ctx.newDb(), alumna(s.id), { studentId: s.id, classId: c2 }, NOW);
      const r = await overlap<unknown>(holdStudent(s.id), primero === 'deshacer' ? [deshacer, reservar] : [reservar, deshacer], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      expect(motivo(r[1])).toBe(primero === 'deshacer' ? 'No te quedan clases para este día.' : CAMBIO_DESPUES);
      expect(await balanceOf(ctx.db, s.pkg), primero).toBe(0);
    }
  });

  it('6. vender contra ajustar a la misma alumna: ninguno se traba y el nuevo espera detrás del ajustado', async () => {
    const s = await withPackage('Vender y ajustar');
    const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId: s.id, ventaId: randomUUID(), typeKey: '3', pago: efectivo(60000) }, NOW);
    const ajustar = () => ajustarPaquete(ctx.newDb(), gerencia, { studentId: s.id, packageId: s.pkg, quedan: 5, motivo: 'correccion' }, NOW);
    const r = await overlap<unknown>(holdStudent(s.id), [vender, ajustar]);
    expect(r.map((x) => motivo(x))).not.toContain(CONCURRENT_CHANGE);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const nuevo = (await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, s.id))).find((p) => p.id !== s.pkg)!;
    expect(nuevo.followsId).toBe(s.pkg);
    expect(await balanceOf(ctx.db, s.pkg)).toBe(5);
    expect(await invariantesReservas(ctx.db, s.id, NOW)).toEqual([]);
  });

  it('7. la misma venta dos veces a la vez (mismo `ventaId`): las dos responden con la misma; un solo paquete y una sola venta (C3)', async () => {
    const s = await withPackage('Doble clic');
    const ventaId = randomUUID();
    const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId: s.id, ventaId, typeKey: '3', pago: efectivo(60000) }, NOW);
    const r = await overlap<{ packageId: string }>(holdStudent(s.id), [vender, vender]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const [x, y] = r as PromiseFulfilledResult<{ packageId: string }>[];
    expect(y.value.packageId).toBe(x.value.packageId);
    expect(await ctx.db.select().from(packageSale).where(eq(packageSale.studentId, s.id))).toHaveLength(1);
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, s.id))).toHaveLength(2); // el de 12 y el vendido
  });

  it('8. deshacer una devolución contra cancelar esa clase, en los dos órdenes: la clase regresa una sola vez (revisión en xhigh, 1)', async () => {
    // Devolver y cancelar la clase bloquean la clase: no se enciman. Deshacer bloquea solo a la alumna, y cancelar la clase
    // también la bloquea antes de leer las devoluciones: se forman detrás de ella.
    for (const [primero, date] of [
      ['deshacer', '2026-11-27'],
      ['cancelar', '2026-11-28'],
    ] as const) {
      const s = await withPackage(`Cancelada ${primero}`);
      const { cls, b } = await faltaEn(s.id, date, '18:00');
      const luego = at(date, '19:30'); // ya terminó, el mismo día: todavía se cancela
      const antes = await balanceOf(ctx.db, s.pkg); // 11
      const { adjustmentId } = await devolverClase(ctx.db, recepcion, { studentId: s.id, bookingId: b, motivo: 'otro' }, luego);
      const deshacer = () => deshacerCambio(ctx.newDb(), recepcion, { studentId: s.id, adjustmentId }, luego);
      const cancelar = () => cancelClass(ctx.newDb(), SISTEMA, { classId: cls }, luego);
      const r = await overlap<unknown>(holdStudent(s.id), primero === 'deshacer' ? [deshacer, cancelar] : [cancelar, deshacer], { inOrder: true });
      if (primero === 'deshacer') {
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']); // deshecha, y la cancelación le regresa la clase
      } else {
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
        expect(motivo(r[1])).toBe(CLASE_CANCELADA);
      }
      expect(await balanceOf(ctx.db, s.pkg), primero).toBe(antes + 1);
      expect(await invariantesReservas(ctx.db, s.id, luego), primero).toEqual([]);
    }
  });

  // 9 y 10 (pedidos por la revisión de la tarea 14): el precio del paquete cambia mientras el equipo cobra. `venderEnTx` lee
  // el precio y lo compara con `precioVisto` antes del candado de la alumna, y `grantPackageTx` lo vuelve a leer ya con la
  // alumna bloqueada: si cambió en medio, `PRECIO_CAMBIO` y la transacción entera se deshace (ni paquete ni venta ni pagos).
  it('9. el precio cambia entre que la venta revisa el precio y toma el candado de la alumna: «El precio de ese paquete cambió…» y no queda nada', async () => {
    const original = await precioDe('3');
    try {
      const s = await withPackage('Precio en medio');
      const ventaId = randomUUID();
      const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId: s.id, ventaId, typeKey: '3', pago: efectivo(original) }, NOW);
      const r = await conCambioEnMedio<unknown>(holdStudent(s.id), [vender], () => ponerPrecio('3', original + 5000), []);
      expect(r.map((x) => x.status)).toEqual(['rejected']);
      expect(motivo(r[0])).toBe(PRECIO_CAMBIO);
      expect(await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaId))).toHaveLength(0);
      expect(await ctx.db.select().from(packageSalePayment).where(eq(packageSalePayment.saleId, ventaId))).toHaveLength(0);
      expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, s.id))).toHaveLength(1); // solo el de 12
      expect(await balanceOf(ctx.db, s.pkg)).toBe(12);
      expect(await invariantesReservas(ctx.db, s.id, NOW)).toEqual([]);
    } finally {
      await ponerPrecio('3', original);
    }
  });

  it('10. dos ventas a la vez con el precio cambiando en medio: la que vio el de antes se rechaza, la que vio el nuevo cobra el nuevo', async () => {
    const original = await precioDe('3');
    const nuevo = original + 5000;
    try {
      const s = await withPackage('Dos ventas y el precio');
      const ventaVieja = randomUUID();
      const ventaNueva = randomUUID();
      const conElDeAntes = () => venderPaquete(ctx.newDb(), recepcion, { studentId: s.id, ventaId: ventaVieja, typeKey: '3', pago: efectivo(original) }, NOW);
      const conElNuevo = () =>
        venderPaquete(
          ctx.newDb(),
          gerencia,
          { studentId: s.id, ventaId: ventaNueva, typeKey: '3', pago: { cortesia: false, precioVisto: nuevo, pagos: [{ method: 'efectivo', amountCents: 30000 }, { method: 'tarjeta', amountCents: nuevo - 30000 }] } },
          NOW,
        );
      const r = await conCambioEnMedio<unknown>(holdStudent(s.id), [conElDeAntes], () => ponerPrecio('3', nuevo), [conElNuevo]);
      expect(r.map((x) => x.status)).toEqual(['rejected', 'fulfilled']);
      expect(motivo(r[0])).toBe(PRECIO_CAMBIO);
      expect(await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaVieja))).toHaveLength(0);
      const [venta] = await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaNueva));
      expect(venta).toMatchObject({ totalCents: nuevo, listPriceCents: nuevo, cortesia: false, studentId: s.id });
      const pagos = await ctx.db.select().from(packageSalePayment).where(eq(packageSalePayment.saleId, ventaNueva));
      expect(pagos.reduce((t, p) => t + p.amountCents, 0)).toBe(nuevo);
      expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, s.id))).toHaveLength(2); // el de 12 y el vendido
      expect(await invariantesReservas(ctx.db, s.id, NOW)).toEqual([]);
    } finally {
      await ponerPrecio('3', original);
    }
  });
});
