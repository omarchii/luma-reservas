import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { booking, freezeRequest, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { HOLDING, balanceOf } from '@/lib/booking/core';
import { liftFreeze, requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { addDays } from '@/lib/booking/time';
import { acceptOffer, joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/*
 * Casos de Fable del 2d con Postgres real: dos operaciones de la misma alumna (o del estudio) encimadas de verdad.
 * En cada una se revisa que ninguna se trabe, que el resultado sea el de hacerlas una después de la otra y que al
 * final todo cuadre (`invariantesReservas`): ninguna clase fuera de su paquete, saldos sin duplicar y la fila acomodada.
 *
 * La alumna de casi todos: su paquete de 12 va del 23 de noviembre al 23 de diciembre; la pausa del 18 al 20 de
 * diciembre lo recorre al 26. El 19, al quitarla, regresan dos días: vence el 24.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
const EL19 = at('2026-12-19', '10:00');
const NO_EN_CURSO = 'Esa pausa ya no está en curso.';

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const message = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const value = (r: PromiseSettledResult<unknown>) => (r.status === 'fulfilled' ? r.value : undefined);

/** Una clase ese día, cada una en su propia hora (un solo salón). */
const horas = new Map<string, number>();
const claseEl = (date: string) => {
  const n = horas.get(date) ?? 0;
  horas.set(date, n + 1);
  return makeClass(ctx.db, studio, date, `${String(7 + n).padStart(2, '0')}:00`);
};
const paquete = async (id: string) => {
  const [p] = await ctx.db.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn, followsId: studentPackage.followsId }).from(studentPackage).where(eq(studentPackage.id, id));
  return { ...p, saldo: await balanceOf(ctx.db, id) };
};
const enPie = (studentId: string) =>
  ctx.db
    .select({ id: booking.id, classId: booking.classId, packageId: booking.packageId })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), inArray(booking.status, HOLDING)));
const todoCuadra = async (studentId: string, now: Date) => expect(await invariantesReservas(ctx.db, studentId, now)).toEqual([]);

/** La alumna con su pausa del 18 al 20 de diciembre ya aceptada; con `fila`, un paquete de 3 esperando detrás. */
async function conPausa(name: string, opts: { fila?: boolean } = {}) {
  const id = await makeStudent(ctx.db, name);
  const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
  const b = opts.fila ? await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '3' }, NOW) : null;
  const r = await requestFreeze(ctx.db, alumna(id), { studentId: id, packageId: a, fromDate: '2026-12-18', toDate: '2026-12-20', reason: 'viaje' }, NOW);
  await resolveFreeze(ctx.db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
  expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-26' });
  return { id, a, b: b as string, requestId: r.requestId };
}
const quitar = (db: typeof ctx.db, who: { id: string; requestId: string }, now = EL19, expectedExpiry?: string) => liftFreeze(db, alumna(who.id), { studentId: who.id, requestId: who.requestId, expectedExpiry }, now);

describe('casos de Fable del 2d, con Postgres real', () => {
  it('quitar la pausa y cambiar una clase a un día después del vencimiento que quedaría: el tope ve el cambio o el cambio ve el vencimiento', async () => {
    // Primero el cambio: la clase queda el 25 y el tope detiene ahí el vencimiento.
    const p = await conPausa('G1a');
    const x = await book(ctx.db, alumna(p.id), { studentId: p.id, classId: await claseEl('2026-12-23') }, EL19);
    const el25 = await claseEl('2026-12-25');
    const r1 = await overlap<unknown>(
      holdStudent(p.id),
      [() => moveBooking(ctx.newDb(), alumna(p.id), { studentId: p.id, bookingId: x.bookingId, toClassId: el25 }, EL19), () => quitar(ctx.db, p)],
      { inOrder: true },
    );
    expect(r1.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(value(r1[1])).toEqual({ ok: true, newExpiry: '2026-12-25' });
    expect(await paquete(p.a)).toMatchObject({ expiresOn: '2026-12-25', saldo: 11 });
    await todoCuadra(p.id, EL19);

    // Primero quitar: vence el 24 y el cambio al 25 ya no cabe; se queda con la que tenía.
    const q = await conPausa('G1b');
    const y = await book(ctx.db, alumna(q.id), { studentId: q.id, classId: await claseEl('2026-12-23') }, EL19);
    const otra25 = await claseEl('2026-12-25');
    const r2 = await overlap<unknown>(
      holdStudent(q.id),
      [() => quitar(ctx.db, q), () => moveBooking(ctx.newDb(), alumna(q.id), { studentId: q.id, bookingId: y.bookingId, toClassId: otra25 }, EL19)],
      { inOrder: true },
    );
    expect(value(r2[0])).toEqual({ ok: true, newExpiry: '2026-12-24' });
    expect(message(r2[1])).toBe('Esa clase queda fuera de tu paquete: vence antes de ese día.');
    expect((await enPie(q.id)).map((b) => b.id)).toEqual([y.bookingId]);
    expect(await paquete(q.a)).toMatchObject({ expiresOn: '2026-12-24', saldo: 11 });
    await todoCuadra(q.id, EL19);

    // Primero quitar, con uno en fila: el de la fila se adelantó al 25 y el cambio sale de ese.
    const f = await conPausa('G1c', { fila: true });
    const z = await book(ctx.db, alumna(f.id), { studentId: f.id, classId: await claseEl('2026-12-23') }, EL19);
    const tercera25 = await claseEl('2026-12-25');
    const r3 = await overlap<unknown>(
      holdStudent(f.id),
      [() => quitar(ctx.db, f), () => moveBooking(ctx.newDb(), alumna(f.id), { studentId: f.id, bookingId: z.bookingId, toClassId: tercera25 }, EL19)],
      { inOrder: true },
    );
    expect(r3.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(value(r3[1])).toMatchObject({ packageId: f.b, paquete: 'siguiente' });
    expect(await paquete(f.a)).toMatchObject({ expiresOn: '2026-12-24', saldo: 12 });
    expect(await paquete(f.b)).toMatchObject({ startsOn: '2026-12-25', expiresOn: '2027-01-24', saldo: 2 });
    await todoCuadra(f.id, EL19);
  });

  it('quitar la pausa y tomar el lugar que le apartó la lista de espera, en los dos órdenes: toma el lugar y el paquete vence ese día', async () => {
    const a810 = at('2026-12-19', '08:10');
    for (const primero of ['tomar', 'quitar'] as const) {
      const p = await conPausa(`G2 ${primero}`);
      const x = await claseEl('2026-12-25');
      const antes = at('2026-12-19', '08:00');
      const [llena] = await fillClass(ctx.db, x, antes);
      const { entryId } = await joinWaitlist(ctx.db, alumna(p.id), { studentId: p.id, classId: x }, antes);
      await cancelBooking(ctx.db, alumna(llena.studentId), { studentId: llena.studentId, bookingId: llena.bookingId }, antes);
      const [e] = await ctx.db.select({ s: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, entryId));
      expect(e.s).toBe('ofrecida');

      const tomar = () => acceptOffer(ctx.newDb(), alumna(p.id), { studentId: p.id, entryId }, a810);
      const quita = () => quitar(ctx.db, p, a810);
      // Las dos bloquean primero esa clase: la que llega antes se queda esperando a la alumna y la otra, la clase.
      const r = await overlap<unknown>(holdStudent(p.id), primero === 'tomar' ? [tomar, quita] : [quita, tomar], { inOrder: true });
      expect(r.map((x2) => x2.status), primero).toEqual(['fulfilled', 'fulfilled']);
      const [rTomar, rQuitar] = primero === 'tomar' ? r : [r[1], r[0]];
      expect(value(rTomar), primero).toMatchObject({ ok: true, booking: { packageId: p.a } });
      expect(value(rQuitar), primero).toEqual({ ok: true, newExpiry: '2026-12-25' });
      expect(await paquete(p.a), primero).toMatchObject({ expiresOn: '2026-12-25', saldo: 11 });
      expect((await enPie(p.id)).map((b) => b.classId)).toEqual([x]);
      await todoCuadra(p.id, a810);
    }
  });

  it('dar un paquete mientras quita la pausa, en los dos órdenes: el nuevo espera al vencimiento ya regresado', async () => {
    for (const primero of ['dar', 'quitar'] as const) {
      const p = await conPausa(`G3 ${primero}`);
      const dar = () => grantPackage(ctx.newDb(), SISTEMA, { studentId: p.id, typeKey: '3' }, EL19);
      const quita = () => quitar(ctx.db, p);
      const r = await overlap<unknown>(holdStudent(p.id), primero === 'dar' ? [dar, quita] : [quita, dar], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
      const nuevo = value(primero === 'dar' ? r[0] : r[1]) as string;
      expect(await paquete(p.a), primero).toMatchObject({ expiresOn: '2026-12-24' });
      expect(await paquete(nuevo), primero).toMatchObject({ startsOn: '2026-12-25', expiresOn: '2027-01-24', followsId: p.a, saldo: 3 });
      await todoCuadra(p.id, EL19);
    }
  });

  it('el estudio cancela su última clase mientras quita la pausa, con uno en fila: no se traban, la clase regresa una vez y la fila sigue al vencimiento', async () => {
    for (const primero of ['estudio', 'quitar'] as const) {
      const p = await conPausa(`G4 ${primero}`, { fila: true });
      const x = await claseEl('2026-12-25');
      const b = await book(ctx.db, alumna(p.id), { studentId: p.id, classId: x }, EL19);
      expect(b.packageId).toBe(p.a);
      const cancela = () => cancelClass(ctx.newDb(), SISTEMA, { classId: x }, EL19);
      const quita = () => quitar(ctx.db, p);
      const r = await overlap<unknown>(holdStudent(p.id), primero === 'estudio' ? [cancela, quita] : [quita, cancela], { inOrder: true });
      expect(r.map((x2) => x2.status), primero).toEqual(['fulfilled', 'fulfilled']);
      expect(await enPie(p.id)).toEqual([]);
      const a = await paquete(p.a);
      expect(a.saldo).toBe(12);
      // `cancelClass` bloquea a la alumna antes de tocar su reserva. Si el estudio va primero, quitar la pausa espera a
      // que se guarde y ya no ve la clase: vence el 24. Si ella va primero, el tope cuenta la clase del 25 y ahí se queda
      // (un día a su favor, como quitarla un momento antes de que el estudio cancele).
      expect(a.expiresOn, primero).toBe(primero === 'estudio' ? '2026-12-24' : '2026-12-25');
      expect(await paquete(p.b), primero).toMatchObject({ startsOn: addDays(a.expiresOn, 1), expiresOn: addDays(a.expiresOn, 31), saldo: 3 });
      const [q] = await ctx.db.select({ s: freezeRequest.status, to: freezeRequest.toDate }).from(freezeRequest).where(eq(freezeRequest.id, p.requestId));
      expect(q).toEqual({ s: 'aceptada', to: '2026-12-18' });
      await todoCuadra(p.id, EL19);
    }
  });

  it('el equipo acepta la pausa del primero mientras ella reserva, con el de la fila, una clase de esos días: en los dos órdenes queda sin esa clase y el de la fila empieza el 29', async () => {
    const el20 = at('2026-12-20', '10:00');
    const preparar = async (name: string) => {
      const id = await makeStudent(ctx.db, name);
      const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      const b = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '3' }, NOW);
      const r = await requestFreeze(ctx.db, alumna(id), { studentId: id, packageId: a, fromDate: '2026-12-22', toDate: '2026-12-26', reason: 'viaje' }, el20);
      return { id, a, b, requestId: r.requestId, clase: await claseEl('2026-12-24') };
    };

    // Reserva primero: el 24 entra con el paquete de la fila; la pausa, al aceptarse, la cancela y regresa a él, que se
    // recorre al 29 (tarea 29, decidido por el usuario el 2026-12-04; antes se quedaba y el de la fila empezaba el 24).
    const p = await preparar('G5a');
    const r1 = await overlap<unknown>(
      holdStudent(p.id),
      [() => book(ctx.newDb(), alumna(p.id), { studentId: p.id, classId: p.clase }, el20), () => resolveFreeze(ctx.db, SISTEMA, { requestId: p.requestId, accept: true }, el20)],
      { inOrder: true },
    );
    expect(r1.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(value(r1[0])).toMatchObject({ packageId: p.b });
    expect(await enPie(p.id)).toEqual([]);
    expect(await paquete(p.a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 12 });
    expect(await paquete(p.b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 3 });
    await todoCuadra(p.id, el20);

    // Acepta primero: el de la fila se recorrió al 29 y el 24 ya no lo cubre nadie.
    const q = await preparar('G5b');
    const r2 = await overlap<unknown>(
      holdStudent(q.id),
      [() => resolveFreeze(ctx.db, SISTEMA, { requestId: q.requestId, accept: true }, el20), () => book(ctx.newDb(), alumna(q.id), { studentId: q.id, classId: q.clase }, el20)],
      { inOrder: true },
    );
    expect(r2[0].status).toBe('fulfilled');
    expect(message(r2[1])).toBe('No te quedan clases para este día.');
    expect(await enPie(q.id)).toEqual([]);
    expect(await paquete(q.b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 3 });
    await todoCuadra(q.id, el20);
  });

  it('el estudio cancela una clase del primero mientras ella reserva la última que le queda: el saldo cuadra y el de la fila empezó hoy o sigue esperando', async () => {
    for (const primero of ['estudio', 'reservar'] as const) {
      const id = await makeStudent(ctx.db, `G6 ${primero}`);
      const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '3' }, NOW);
      const b = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      const c1 = await claseEl('2026-11-24');
      await book(ctx.db, alumna(id), { studentId: id, classId: c1 }, NOW);
      await book(ctx.db, alumna(id), { studentId: id, classId: await claseEl('2026-11-25') }, NOW);
      const c3 = await claseEl('2026-11-26');
      const cancela = () => cancelClass(ctx.newDb(), SISTEMA, { classId: c1 }, NOW);
      const reserva = () => book(ctx.db, alumna(id), { studentId: id, classId: c3 }, NOW);
      const r = await overlap<unknown>(holdStudent(id), primero === 'estudio' ? [cancela, reserva] : [reserva, cancela], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
      // Tres clases, dos en pie (la del 25 y la del 26): le queda una, pase lo que pase primero.
      expect(await balanceOf(ctx.db, a), primero).toBe(1);
      expect(await balanceOf(ctx.db, b), primero).toBe(12);
      expect((await enPie(id)).map((x) => x.packageId), primero).toEqual([a, a]);
      // Si la reserva vio el paquete con una sola clase (la que regresa el estudio todavía no estaba guardada), se le
      // acabó y el de la fila empezó hoy, y ya no se mueve aunque después le regrese esa: es lo mismo que reservar un
      // momento antes de que el estudio cancele. Si vio dos, el de la fila sigue esperando.
      expect(['2026-11-23', '2026-12-24'], primero).toContain((await paquete(b)).startsOn);
      await todoCuadra(id, NOW);
    }
  });

  it('«Quitar la pausa» dos veces a la vez antes de que empiece, con la fecha que vio y uno en fila: se quita una vez', async () => {
    const p = await conPausa('G7', { fila: true });
    expect(await paquete(p.b)).toMatchObject({ startsOn: '2026-12-27' });
    const r = await overlap<unknown>(holdStudent(p.id), [() => quitar(ctx.db, p, NOW, '2026-12-23'), () => quitar(ctx.newDb(), p, NOW, '2026-12-23')]);
    expect(r.filter((x) => x.status === 'fulfilled').map(value)).toEqual([{ ok: true, newExpiry: '2026-12-23' }]);
    expect(r.map(message).filter(Boolean)).toEqual([NO_EN_CURSO]);
    expect(await paquete(p.a)).toMatchObject({ expiresOn: '2026-12-23' });
    expect(await paquete(p.b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23' });
    const [q] = await ctx.db.select({ s: freezeRequest.status }).from(freezeRequest).where(eq(freezeRequest.id, p.requestId));
    expect(q.s).toBe('quitada');
    await todoCuadra(p.id, NOW);
  });

  it('quitar la pausa y reservar el 25 con uno en fila: la clase sale del primero (y el tope la cuida) o del de la fila, que ya se adelantó', async () => {
    // Reserva primero: el primero todavía cubre el 25.
    const p = await conPausa('G8a', { fila: true });
    const x = await claseEl('2026-12-25');
    const r1 = await overlap<unknown>(holdStudent(p.id), [() => book(ctx.newDb(), alumna(p.id), { studentId: p.id, classId: x }, EL19), () => quitar(ctx.db, p)], { inOrder: true });
    expect(r1.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(value(r1[0])).toMatchObject({ packageId: p.a });
    expect(value(r1[1])).toEqual({ ok: true, newExpiry: '2026-12-25' });
    expect(await paquete(p.b)).toMatchObject({ startsOn: '2026-12-26', expiresOn: '2027-01-25', saldo: 3 });
    await todoCuadra(p.id, EL19);

    // Quita primero: el primero vence el 24 y el de la fila empieza el 25.
    const q = await conPausa('G8b', { fila: true });
    const y = await claseEl('2026-12-25');
    const r2 = await overlap<unknown>(holdStudent(q.id), [() => quitar(ctx.db, q), () => book(ctx.newDb(), alumna(q.id), { studentId: q.id, classId: y }, EL19)], { inOrder: true });
    expect(r2.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(value(r2[0])).toEqual({ ok: true, newExpiry: '2026-12-24' });
    expect(value(r2[1])).toMatchObject({ packageId: q.b });
    expect(await paquete(q.a)).toMatchObject({ expiresOn: '2026-12-24', saldo: 12 });
    expect(await paquete(q.b)).toMatchObject({ startsOn: '2026-12-25', expiresOn: '2027-01-24', saldo: 2 });
    await todoCuadra(q.id, EL19);
  });

  it('toma el lugar apartado mientras el equipo acepta una pausa que incluye ese día, en los dos órdenes: no queda con clase en la pausa ni pierde la suya', async () => {
    const antes = at('2026-12-20', '08:00');
    const a810 = at('2026-12-20', '08:10');
    for (const primero of ['tomar', 'aceptar'] as const) {
      const id = await makeStudent(ctx.db, `G9 ${primero}`);
      const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      const x = await claseEl('2026-12-22');
      const [llena] = await fillClass(ctx.db, x, antes);
      const { entryId } = await joinWaitlist(ctx.db, alumna(id), { studentId: id, classId: x }, antes);
      await cancelBooking(ctx.db, alumna(llena.studentId), { studentId: llena.studentId, bookingId: llena.bookingId }, antes);
      const req = await requestFreeze(ctx.db, alumna(id), { studentId: id, packageId: a, fromDate: '2026-12-21', toDate: '2026-12-23', reason: 'viaje' }, antes);

      const tomar = () => acceptOffer(ctx.newDb(), alumna(id), { studentId: id, entryId }, a810);
      const aceptar = () => resolveFreeze(ctx.db, SISTEMA, { requestId: req.requestId, accept: true }, a810);
      const r = await overlap<unknown>(holdStudent(id), primero === 'tomar' ? [tomar, aceptar] : [aceptar, tomar], { inOrder: true });
      const [rTomar, rAceptar] = primero === 'tomar' ? r : [r[1], r[0]];
      expect(rAceptar.status, primero).toBe('fulfilled');
      // Si tomó primero, la pausa le regresó esa clase; si no, ya no estaba en la lista.
      if (primero === 'tomar') expect(value(rTomar)).toMatchObject({ ok: true });
      else expect(message(rTomar)).toBe('Ya no estás en esa lista.');
      expect(await enPie(id), primero).toEqual([]);
      expect(await paquete(a), primero).toMatchObject({ expiresOn: '2026-12-26', saldo: 12 });
      await todoCuadra(id, a810);
    }
  });

  it('cambia una clase a un día de la pausa mientras el equipo la acepta: si el cambio entra primero, la pausa vuelve a empezar, la ve y la regresa', async () => {
    const el15 = at('2026-12-15', '10:00');
    const preparar = async (name: string) => {
      const id = await makeStudent(ctx.db, name);
      const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      const b = await book(ctx.db, alumna(id), { studentId: id, classId: await claseEl('2026-12-17') }, el15);
      const req = await requestFreeze(ctx.db, alumna(id), { studentId: id, packageId: a, fromDate: '2026-12-20', toDate: '2026-12-22', reason: 'viaje' }, el15);
      return { id, a, bookingId: b.bookingId, requestId: req.requestId, al21: await claseEl('2026-12-21') };
    };
    const cambiar = (p: Awaited<ReturnType<typeof preparar>>) => () => moveBooking(ctx.newDb(), alumna(p.id), { studentId: p.id, bookingId: p.bookingId, toClassId: p.al21 }, el15);
    const aceptar = (p: Awaited<ReturnType<typeof preparar>>) => () => resolveFreeze(ctx.db, SISTEMA, { requestId: p.requestId, accept: true }, el15);

    // El cambio primero: la pausa no había bloqueado la clase del 21 (no tenía nada ahí); al verla, vuelve a empezar.
    const p = await preparar('G10a');
    const r1 = await overlap<unknown>(holdStudent(p.id), [cambiar(p), aceptar(p)], { inOrder: true });
    expect(r1.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await enPie(p.id)).toEqual([]);
    expect(await paquete(p.a)).toMatchObject({ expiresOn: '2026-12-26', saldo: 12 });
    await todoCuadra(p.id, el15);

    // La pausa primero: el 21 ya está en pausa y el cambio no se hace; se queda con la del 17.
    const q = await preparar('G10b');
    const r2 = await overlap<unknown>(holdStudent(q.id), [aceptar(q), cambiar(q)], { inOrder: true });
    expect(r2[0].status).toBe('fulfilled');
    expect(message(r2[1])).toBe('Esa clase queda fuera de tu paquete: ese día está en pausa.');
    expect((await enPie(q.id)).map((b) => b.id)).toEqual([q.bookingId]);
    expect(await paquete(q.a)).toMatchObject({ expiresOn: '2026-12-26', saldo: 11 });
    await todoCuadra(q.id, el15);
  });

  it('el estudio cancela dos clases a la vez con las mismas dos alumnas en las dos, cada una con su fila: no se traban y a cada una le regresan sus dos clases', async () => {
    const alumnas: { id: string; a: string; b: string }[] = [];
    for (const name of ['G11 uno', 'G11 dos']) {
      const id = await makeStudent(ctx.db, name);
      const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '3' }, NOW);
      const b = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      alumnas.push({ id, a, b });
    }
    const [x, y, z] = [await claseEl('2026-11-27'), await claseEl('2026-11-28'), await claseEl('2026-11-29')];
    // Cada una reserva sus tres clases: se le acaban y su paquete de la fila empieza hoy.
    for (const s of alumnas) for (const c of [x, y, z]) await book(ctx.db, alumna(s.id), { studentId: s.id, classId: c }, NOW);
    for (const s of alumnas) expect(await paquete(s.b)).toMatchObject({ startsOn: '2026-11-23' });
    const primera = [...alumnas].sort((m, n) => m.id.localeCompare(n.id))[0];
    const r = await overlap<{ returned: number }>(holdStudent(primera.id), [() => cancelClass(ctx.db, SISTEMA, { classId: x }, NOW), () => cancelClass(ctx.newDb(), SISTEMA, { classId: y }, NOW)]);
    expect(r.map((v) => (v.status === 'fulfilled' ? v.value.returned : message(v)))).toEqual([2, 2]);
    for (const s of alumnas) {
      expect(await balanceOf(ctx.db, s.a)).toBe(2);
      expect((await enPie(s.id)).map((b) => b.classId)).toEqual([z]);
      expect(await paquete(s.b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23', saldo: 12 });
      await todoCuadra(s.id, NOW);
    }
  });

  // Duda 3, decidido por el usuario el 2026-12-04: el estudio cancela la clase que ella canceló tarde y le regresa el día.
  it('Ilimitado: el estudio cancela la clase que canceló tarde mientras ella reserva otra ese día: o la reserva ve el día gastado, o ya lo ve libre', async () => {
    for (const primero of ['estudio', 'reservar'] as const) {
      const id = await makeStudent(ctx.db, `D3 ${primero}`);
      const i = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: 'ilimitado' }, NOW);
      const fecha = primero === 'estudio' ? '2026-11-27' : '2026-11-28';
      const x = await claseEl(fecha);
      const y = await claseEl(fecha);
      const b = await book(ctx.db, alumna(id), { studentId: id, classId: x }, NOW);
      await cancelBooking(ctx.db, alumna(id), { studentId: id, bookingId: b.bookingId, expected: 'tarde' }, at(fecha, '03:00'));
      const t = at(fecha, '04:00');
      const cancela = () => cancelClass(ctx.newDb(), SISTEMA, { classId: x }, t);
      const reserva = () => book(ctx.db, alumna(id), { studentId: id, classId: y }, t);
      const r = await overlap<unknown>(holdStudent(id), primero === 'estudio' ? [cancela, reserva] : [reserva, cancela], { inOrder: true });
      const [rc, rr] = primero === 'estudio' ? r : [r[1], r[0]];
      expect(value(rc), primero).toEqual({ returned: 1, avisadas: 1 });
      if (primero === 'estudio') {
        // El estudio bloquea a la alumna antes de tocar su reserva: la reserva espera a que se guarde y ya ve el día libre.
        expect(rr.status, primero).toBe('fulfilled');
        expect((await enPie(id)).map((e) => [e.classId, e.packageId])).toEqual([[y, i]]);
      } else {
        // Reservó primero: en ese momento el día seguía gastado. Después del estudio, ya puede.
        expect(message(rr), primero).toBe('No te quedan clases para este día.');
        expect(await enPie(id)).toEqual([]);
        await book(ctx.db, alumna(id), { studentId: id, classId: y }, at(fecha, '04:05'));
      }
      const [x2] = await ctx.db.select({ s: booking.status }).from(booking).where(eq(booking.id, b.bookingId));
      expect(x2.s, primero).toBe('cancelada');
      await todoCuadra(id, t);
    }
  });

  it('ella cancela tarde mientras el estudio cancela esa clase: la clase regresa una sola vez, sea cual sea el orden', async () => {
    for (const primero of ['ella', 'estudio'] as const) {
      const id = await makeStudent(ctx.db, `D3b ${primero}`);
      const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      const x = await claseEl('2026-11-29');
      const b = await book(ctx.db, alumna(id), { studentId: id, classId: x }, NOW);
      const t = at('2026-11-29', '03:00');
      const ella = () => cancelBooking(ctx.newDb(), alumna(id), { studentId: id, bookingId: b.bookingId, expected: 'tarde' }, t);
      const estudio = () => cancelClass(ctx.db, SISTEMA, { classId: x }, t);
      const r = await overlap<unknown>(holdClass(x), primero === 'ella' ? [ella, estudio] : [estudio, ella], { inOrder: true });
      if (primero === 'ella') expect(r.map((v) => v.status)).toEqual(['fulfilled', 'fulfilled']);
      else expect(r.map((v) => v.status)).toEqual(['fulfilled', 'rejected']);
      expect(await balanceOf(ctx.db, a), primero).toBe(12);
      const [x2] = await ctx.db.select({ s: booking.status }).from(booking).where(eq(booking.id, b.bookingId));
      expect(x2.s, primero).toBe('cancelada');
      await todoCuadra(id, t);
    }
  });
});
