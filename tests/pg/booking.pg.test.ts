import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db, Tx } from '@/db';
import { booking, classSession, creditMovement, studentNotification, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { expireOffers, runBookingTick } from '@/lib/booking/clock';
import { NoCreditError, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { acceptOffer, joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
const MIN = 60_000;

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

const holdEntries = (entryIds: string[]) => (tx: Tx) => tx.select({ id: waitlistEntry.id }).from(waitlistEntry).where(inArray(waitlistEntry.id, entryIds)).for('update');

/** Otra conexión que cuenta cuántas transacciones abre: si Postgres corta una por un cruce, la repite y se nota. */
function countedDb() {
  const d: Db = ctx.newDb();
  return { d, tx: vi.spyOn(d, 'transaction') };
}

/** Cada prueba usa su propio día, para que las clases no choquen entre sí (un solo salón por hora). */
let day = 0;
const nextDate = () => `2026-11-${String(24 + (day++ % 6)).padStart(2, '0')}`;
let hour = 7;
const nextTime = () => `${String(hour++).padStart(2, '0')}:00`;

async function withPackage(name: string, typeKey = '12') {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey }, NOW);
  return { id, pkg };
}

describe('reservas, con Postgres real', () => {
  it('dos alumnas por el mismo reformer a la vez: una lo toma y la otra ve el lugar tomado', async () => {
    const cls = await makeClass(ctx.db, studio, nextDate(), nextTime());
    const a = await withPackage('A1');
    const b = await withPackage('B1');
    const want = studio.reformers[2].id;
    const r = await overlap(holdClass(cls), [
      () => book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls, reformerId: want }, NOW),
      () => book(ctx.newDb(), alumna(b.id), { studentId: b.id, classId: cls, reformerId: want }, NOW),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(PlaceTakenError);
    const rows = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls), eq(booking.reformerId, want)));
    expect(rows).toHaveLength(1);
    expect((await balanceOf(ctx.db, a.pkg)) + (await balanceOf(ctx.db, b.pkg))).toBe(23);
  });

  it('la misma alumna reserva dos clases a la vez con una sola clase en su paquete: solo entra una', async () => {
    const date = nextDate();
    const c1 = await makeClass(ctx.db, studio, date, nextTime());
    const c2 = await makeClass(ctx.db, studio, date, nextTime());
    const a = await withPackage('A2', 'muestra');
    const r = await overlap(holdStudent(a.id), [
      () => book(ctx.db, alumna(a.id), { studentId: a.id, classId: c1 }, NOW),
      () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: c2 }, NOW),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(NoCreditError);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(0);
  });

  it('una oferta que vence justo cuando la alumna la toma: se acabó el tiempo, una sola vez, y pasa a la siguiente', async () => {
    const cls = await makeClass(ctx.db, studio, nextDate(), nextTime());
    const llena = await fillClass(ctx.db, cls, NOW);
    const a = await withPackage('A3');
    const b = await withPackage('B3');
    const ea = await joinWaitlist(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, NOW);
    const eb = await joinWaitlist(ctx.db, alumna(b.id), { studentId: b.id, classId: cls }, NOW);
    const T = new Date(NOW.getTime() + 60 * MIN);
    await cancelBooking(ctx.db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, T);
    const late = new Date(T.getTime() + 30 * MIN);
    // acceptOffer vence primero, en su propia transacción, las ofertas ya pasadas (settleDueOffers): esa es la que espera.
    const r = await overlap<unknown>(holdClass(cls), [
      () => acceptOffer(ctx.db, alumna(a.id), { studentId: a.id, entryId: ea.entryId }, late),
      () => expireOffers(ctx.newDb(), late),
    ]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((r[0] as PromiseFulfilledResult<unknown>).value).toEqual({ ok: false, reason: 'se_acabo_el_tiempo' });
    const entries = await ctx.db
      .select()
      .from(waitlistEntry)
      .where(inArray(waitlistEntry.id, [ea.entryId, eb.entryId]));
    expect(entries.find((e) => e.id === ea.entryId)?.status).toBe('vencida');
    expect(entries.find((e) => e.id === eb.entryId)?.status).toBe('ofrecida');
    const avisos = await ctx.db
      .select()
      .from(studentNotification)
      .where(and(eq(studentNotification.studentId, a.id), eq(studentNotification.kind, 'tiempo_acabado')));
    expect(avisos).toHaveLength(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  it('una pausa que se acepta mientras la alumna reserva en esos días: no queda ninguna reserva dentro de la pausa', async () => {
    const date = nextDate();
    const cls = await makeClass(ctx.db, studio, date, nextTime());
    const a = await withPackage('A4');
    const req = await requestFreeze(ctx.db, alumna(a.id), { studentId: a.id, packageId: a.pkg, fromDate: date, toDate: date, reason: 'viaje' }, NOW);
    const r = await overlap<unknown>(holdStudent(a.id), [
      () => resolveFreeze(ctx.db, SISTEMA, { requestId: req.requestId, accept: true }, NOW),
      () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: cls }, NOW),
    ]);
    expect(r[0].status).toBe('fulfilled');
    // Si la pausa entró primero, reservar ya no se pudo; si la reserva entró primero, la pausa la regresó.
    if (r[1].status === 'rejected') expect(reason(r[1])).toBeInstanceOf(NoCreditError);
    const live = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.studentId, a.id), eq(booking.status, 'reservada')));
    expect(live).toHaveLength(0);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  it('el estudio cancela una clase mientras una alumna la reserva: nadie se queda con lugar ni pierde su clase', async () => {
    const cls = await makeClass(ctx.db, studio, nextDate(), nextTime());
    const a = await withPackage('A6');
    const r = await overlap<unknown>(holdClass(cls), [
      () => cancelClass(ctx.db, SISTEMA, { classId: cls }, NOW),
      () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: cls }, NOW),
    ]);
    expect(r[0].status).toBe('fulfilled');
    // Si la cancelación entró primero, reservar ya no se pudo; si la reserva entró primero, la cancelación la regresó.
    if (r[1].status === 'rejected') expect((reason(r[1]) as Error).message).toBe('El estudio canceló esta clase.');
    const live = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls), eq(booking.status, 'reservada')));
    expect(live).toHaveLength(0);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  it('la reserva entra justo antes de que se acepte la pausa: la pausa la ve (aunque no la vio al empezar) y la regresa', async () => {
    const date = nextDate();
    const cls = await makeClass(ctx.db, studio, date, nextTime());
    const a = await withPackage('A7');
    const req = await requestFreeze(ctx.db, alumna(a.id), { studentId: a.id, packageId: a.pkg, fromDate: date, toDate: date, reason: 'viaje' }, NOW);
    const freezer = countedDb();
    // La reserva queda primero en la fila de la alumna; la pausa lee sus clases (todavía ninguna) y se forma detrás.
    const r = await overlap<unknown>(
      holdStudent(a.id),
      [() => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: cls }, NOW), () => resolveFreeze(freezer.d, SISTEMA, { requestId: req.requestId, accept: true }, NOW)],
      { inOrder: true },
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const made = (r[0] as PromiseFulfilledResult<{ bookingId: string }>).value;
    // La primera vuelta encontró una reserva en una clase que no bloqueó y volvió a empezar.
    expect(freezer.tx).toHaveBeenCalledTimes(2);
    const [b] = await ctx.db.select().from(booking).where(eq(booking.id, made.bookingId));
    expect(b.status).toBe('cancelada');
    const back = await ctx.db
      .select()
      .from(creditMovement)
      .where(and(eq(creditMovement.bookingId, made.bookingId), eq(creditMovement.reason, 'pausa')));
    expect(back).toHaveLength(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  it('dos alumnas cancelan cada una en su clase mientras esperan en la de la otra: las dos terminan sin trabarse', async () => {
    const date = nextDate();
    const cx = await makeClass(ctx.db, studio, date, nextTime());
    const cy = await makeClass(ctx.db, studio, date, nextTime());
    const a = await withPackage('A8');
    const b = await withPackage('B8');
    const ax = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: cx }, NOW);
    const by = await book(ctx.db, alumna(b.id), { studentId: b.id, classId: cy }, NOW);
    for (const cls of [cx, cy]) {
      for (let i = 1; i <= 4; i++) {
        const f = await withPackage(`Llena ${i}`);
        await book(ctx.db, alumna(f.id), { studentId: f.id, classId: cls }, NOW);
      }
    }
    const ay = await joinWaitlist(ctx.db, alumna(a.id), { studentId: a.id, classId: cy }, NOW);
    const bx = await joinWaitlist(ctx.db, alumna(b.id), { studentId: b.id, classId: cx }, NOW);
    const ca = countedDb();
    const cb = countedDb();
    // Se detienen al apartar el lugar para la otra: cada una ya tiene bloqueadas su clase y a sí misma.
    // Al soltarlas, cada una deja el aviso en la bandeja de la otra (que la otra tiene bloqueada).
    const r = await overlap<unknown>(holdEntries([ay.entryId, bx.entryId]), [
      () => cancelBooking(ca.d, alumna(a.id), { studentId: a.id, bookingId: ax.bookingId }, NOW),
      () => cancelBooking(cb.d, alumna(b.id), { studentId: b.id, bookingId: by.bookingId }, NOW),
    ]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    // Ninguna se cortó por un cruce y se repitió.
    expect(ca.tx).toHaveBeenCalledTimes(1);
    expect(cb.tx).toHaveBeenCalledTimes(1);
    const entries = await ctx.db
      .select()
      .from(waitlistEntry)
      .where(inArray(waitlistEntry.id, [ay.entryId, bx.entryId]));
    expect(entries.map((e) => e.status)).toEqual(['ofrecida', 'ofrecida']);
    for (const s of [a, b]) {
      const avisos = await ctx.db
        .select()
        .from(studentNotification)
        .where(and(eq(studentNotification.studentId, s.id), eq(studentNotification.kind, 'lugar_liberado')));
      expect(avisos).toHaveLength(1);
      expect(await balanceOf(ctx.db, s.pkg)).toBe(12);
    }
  });

  it('dos pasos del reloj a la vez no duplican nada', async () => {
    const date = nextDate();
    const cls = await makeClass(ctx.db, studio, date, nextTime());
    const a = await withPackage('A5');
    await book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, NOW);
    const [c] = await ctx.db.select().from(classSession).where(eq(classSession.id, cls));
    const end = new Date(c.startsAt.getTime() + 50 * MIN);
    const r = await Promise.all([runBookingTick(ctx.db, end), runBookingTick(ctx.newDb(), end)]);
    // Para esa hora ya terminaron también clases de las pruebas de arriba: entre los dos pasos, cada una se cierra una sola vez.
    const closed = await ctx.db.select({ id: classSession.id }).from(classSession).where(isNotNull(classSession.closedAt));
    expect(r[0].terminadas).toBeGreaterThanOrEqual(0);
    expect(r[1].terminadas).toBeGreaterThanOrEqual(0);
    expect(r[0].terminadas + r[1].terminadas).toBe(closed.length);
    const taken = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.studentId, a.id), eq(booking.status, 'tomada')));
    expect(taken).toHaveLength(1);
    const metas = await ctx.db
      .select()
      .from(studentNotification)
      .where(and(eq(studentNotification.studentId, a.id), eq(studentNotification.kind, 'meta')));
    expect(metas).toHaveLength(1);
  });
});

describe('cerrar un día, con Postgres real', () => {
  // Su propio día (las demás pruebas usan del 24 al 29) y con clases elegidas: no toca clases de otras pruebas.
  const DIA = '2026-11-30';

  it('cerrar un día, cancelar una de sus clases y reservar a la vez: ninguna se traba ni deja nada a medias', async () => {
    const c1 = await makeClass(ctx.db, studio, DIA, '18:00');
    const c2 = await makeClass(ctx.db, studio, DIA, '19:00');
    const c3 = await makeClass(ctx.db, studio, DIA, '20:00');
    const ambas = await withPackage('Ambas');
    const otra = await withPackage('Otra');
    await book(ctx.db, alumna(ambas.id), { studentId: ambas.id, classId: c1 }, NOW);
    await book(ctx.db, alumna(ambas.id), { studentId: ambas.id, classId: c2 }, NOW);
    await book(ctx.db, alumna(otra.id), { studentId: otra.id, classId: c2 }, NOW);
    expect(await balanceOf(ctx.db, ambas.pkg)).toBe(10);
    const cierra = countedDb();
    const cancela = countedDb();
    const reserva = countedDb();
    const r = await overlap<unknown>(
      async (tx) => {
        await holdClass(c1)(tx);
        await holdClass(c2)(tx);
        await holdStudent(ambas.id)(tx);
      },
      [
        () => closeDay(cierra.d, SISTEMA, { date: DIA, classIds: [c1, c2] }, NOW),
        () => cancelClass(cancela.d, SISTEMA, { classId: c2 }, NOW),
        () => book(reserva.d, alumna(ambas.id), { studentId: ambas.id, classId: c3 }, NOW),
      ],
    );
    // Nadie se trabó: cada una corrió en una sola transacción (un cruce la habría repetido).
    expect(cierra.tx).toHaveBeenCalledTimes(1);
    expect(cancela.tx).toHaveBeenCalledTimes(1);
    expect(reserva.tx).toHaveBeenCalledTimes(1);
    expect(r[2].status).toBe('fulfilled');
    const estado = async (id: string) => (await ctx.db.select().from(classSession).where(eq(classSession.id, id)))[0].status;
    expect(await estado(c2)).toBe('cancelada');
    if (r[0].status === 'fulfilled') {
      // El cierre entró primero: cancelar la de las 7 ya no hizo nada.
      expect((reason(r[1]) as Error).message).toBe('Esta clase ya estaba cancelada.');
      expect(await estado(c1)).toBe('cancelada');
      expect(await balanceOf(ctx.db, ambas.pkg)).toBe(11); // regresaron las dos; gastó la de las 8
    } else {
      // La cancelación entró primero: el cierre no hizo nada, ni en la de las 6.
      expect((reason(r[0]) as Error).message).toBe('Alguna de esas clases ya empezó, ya no está o no es de esa parte del día. Carga otra vez el día.');
      expect(r[1].status).toBe('fulfilled');
      expect(await estado(c1)).toBe('programada');
      expect(await balanceOf(ctx.db, ambas.pkg)).toBe(10); // regresó la de las 7; gastó la de las 8
    }
    expect(await balanceOf(ctx.db, otra.pkg)).toBe(12);
  });

  it('cerrar el día bloquea a todas sus alumnas antes, en orden: no se traba con otra cancelación que las toma por id', async () => {
    // Dos clases del día: closeDay las procesa en orden de id. La primera solo tiene a la de id mayor y la segunda solo a
    // la de id menor; otra clase (c3) tiene a las dos. Sin el bloqueo previo, closeDay tomaría a la mayor y luego
    // esperaría a la menor, mientras cancelClass(c3) tiene a la menor y espera a la mayor: Postgres cortaría una (40P01)
    // y la repetiría.
    const [primera, segunda] = [await makeClass(ctx.db, studio, DIA, '10:00'), await makeClass(ctx.db, studio, DIA, '11:00')].sort();
    const c3 = await makeClass(ctx.db, studio, DIA, '12:00');
    const [baja, alta] = [await withPackage('Uno'), await withPackage('Dos')].sort((a, b) => (a.id < b.id ? -1 : 1));
    await book(ctx.db, alumna(alta.id), { studentId: alta.id, classId: primera }, NOW);
    await book(ctx.db, alumna(baja.id), { studentId: baja.id, classId: segunda }, NOW);
    await book(ctx.db, alumna(baja.id), { studentId: baja.id, classId: c3 }, NOW);
    await book(ctx.db, alumna(alta.id), { studentId: alta.id, classId: c3 }, NOW);
    const cancela = countedDb();
    const cierra = countedDb();
    const r = await overlap<unknown>(
      holdStudent(baja.id),
      [() => cancelClass(cancela.d, SISTEMA, { classId: c3 }, NOW), () => closeDay(cierra.d, SISTEMA, { date: DIA, classIds: [primera, segunda] }, NOW)],
      { inOrder: true },
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(cancela.tx).toHaveBeenCalledTimes(1);
    expect(cierra.tx).toHaveBeenCalledTimes(1);
    expect(await balanceOf(ctx.db, baja.pkg)).toBe(12);
    expect(await balanceOf(ctx.db, alta.pkg)).toBe(12);
  });
});
