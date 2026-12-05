import { and, eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { booking, classSession, creditMovement, freezeRequest, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking, changeReformer } from '@/lib/booking/cancel';
import { ClassFullError, HOLDING, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { liftFreeze, requestFreeze, resolveFreeze, withdrawFreeze } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
const HOUR = 3_600_000;

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { lockWaiters, overlap } = overlapTools(() => ctx);
const message = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;

/** Cada clase en su propia hora (un solo salón: no hay dos clases en pie a la misma hora), del 24 al 29 de noviembre. */
let slot = 0;
const nextClass = () => {
  const i = slot++;
  return makeClass(ctx.db, studio, `2026-11-${24 + Math.floor(i / 12)}`, `${String(7 + (i % 12)).padStart(2, '0')}:00`);
};
const startOf = async (classId: string) => (await ctx.db.select({ s: classSession.startsAt }).from(classSession).where(eq(classSession.id, classId)))[0].s;

async function withPackage(name: string) {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
  return { id, pkg };
}

describe('Mis clases, con Postgres real', () => {
  it('«Sí, cancelarla» tocado dos veces a la vez, ya tarde: la clase se pierde una sola vez', async () => {
    const cls = await nextClass();
    const a = await withPackage('A1');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, NOW);
    const tarde = new Date((await startOf(cls)).getTime() - 3 * HOUR);
    const r = await overlap(holdClass(cls), [
      () => cancelBooking(ctx.db, alumna(a.id), { studentId: a.id, bookingId: b.bookingId, expected: 'tarde' }, tarde),
      () => cancelBooking(ctx.newDb(), alumna(a.id), { studentId: a.id, bookingId: b.bookingId, expected: 'tarde' }, tarde),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(message(r.find((x) => x.status === 'rejected')!)).toBe('Esta reserva ya está cancelada.');
    const moves = await ctx.db.select().from(creditMovement).where(eq(creditMovement.bookingId, b.bookingId));
    expect(moves.map((m) => m.reason).sort()).toEqual(['cancelacion_tarde', 'reserva']);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
  });

  it('«Sí, cancelar» tocado dos veces a la vez, a tiempo: la clase regresa una sola vez', async () => {
    const cls = await nextClass();
    const a = await withPackage('A2');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, NOW);
    const r = await overlap(holdClass(cls), [
      () => cancelBooking(ctx.db, alumna(a.id), { studentId: a.id, bookingId: b.bookingId, expected: 'a_tiempo' }, NOW),
      () => cancelBooking(ctx.newDb(), alumna(a.id), { studentId: a.id, bookingId: b.bookingId, expected: 'a_tiempo' }, NOW),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    // El segundo falla porque ya estaba cancelada, no por otra razón (por ejemplo, reintentos agotados).
    expect(message(r.find((x) => x.status === 'rejected')!)).toBe('Esta reserva ya está cancelada.');
    const moves = await ctx.db.select().from(creditMovement).where(eq(creditMovement.bookingId, b.bookingId));
    expect(moves.map((m) => m.reason).sort()).toEqual(['cancelacion', 'reserva']);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  it('cancelar y cambiar de clase la misma reserva a la vez: gana una, y el saldo cuadra', async () => {
    const from = await nextClass();
    const to = await nextClass();
    const a = await withPackage('A3');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: from }, NOW);
    // Cancelar llega primero: ya tiene la clase bloqueada y espera a la alumna; cambiar espera esa clase.
    const r = await overlap<unknown>(
      holdStudent(a.id),
      [
        () => cancelBooking(ctx.db, alumna(a.id), { studentId: a.id, bookingId: b.bookingId }, NOW),
        () => moveBooking(ctx.newDb(), alumna(a.id), { studentId: a.id, bookingId: b.bookingId, toClassId: to }, NOW),
      ],
      { inOrder: true },
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(message(r[1])).toBe('Esta reserva ya está cancelada.');
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
    const live = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.studentId, a.id), inArray(booking.status, HOLDING)));
    expect(live).toEqual([]);
    // Ganó cancelar: la reserva tiene su reserva y su cancelación, y nada de un cambio (`moveBooking` dejaría
    // un «cambio» de +1 en esta y una reserva nueva en la otra clase con su «cambio» de −1).
    const moves = await ctx.db.select({ r: creditMovement.reason }).from(creditMovement).where(eq(creditMovement.packageId, a.pkg));
    expect(moves.map((m) => m.r).sort()).toEqual(['alta', 'cancelacion', 'reserva']);
    const suyas = await ctx.db.select({ r: creditMovement.reason }).from(creditMovement).where(eq(creditMovement.bookingId, b.bookingId));
    expect(suyas.map((m) => m.r).sort()).toEqual(['cancelacion', 'reserva']);
    expect(await ctx.db.select().from(booking).where(and(eq(booking.studentId, a.id), eq(booking.classId, to)))).toEqual([]);
  });

  it('cambiar de clase mientras otra toma el último lugar de la nueva: se queda con la que tenía', async () => {
    const from = await nextClass();
    const to = await nextClass();
    const a = await withPackage('A4');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: from }, NOW);
    for (let i = 1; i <= 4; i++) {
      const f = await withPackage(`Llena ${i}`);
      await book(ctx.db, alumna(f.id), { studentId: f.id, classId: to }, NOW);
    }
    const otra = await withPackage('B4');
    const r = await overlap(
      holdClass(to),
      [
        () => book(ctx.db, alumna(otra.id), { studentId: otra.id, classId: to }, NOW),
        () => moveBooking(ctx.newDb(), alumna(a.id), { studentId: a.id, bookingId: b.bookingId, toClassId: to }, NOW),
      ],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    expect(reason(r[1])).toBeInstanceOf(ClassFullError);
    const [old] = await ctx.db.select().from(booking).where(eq(booking.id, b.bookingId));
    expect(old.status).toBe('reservada');
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
    const enLaNueva = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.studentId, a.id), eq(booking.classId, to)));
    expect(enLaNueva).toEqual([]);
  });

  it('cambiar de lugar mientras otra reserva ese mismo reformer: uno solo lo tiene', async () => {
    const cls = await nextClass();
    const a = await withPackage('A5');
    const b = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls, reformerId: studio.reformers[2].id }, NOW);
    const otra = await withPackage('B5');
    const want = studio.reformers[4].id;
    const r = await overlap(holdClass(cls), [
      () => changeReformer(ctx.db, alumna(a.id), { studentId: a.id, bookingId: b.bookingId, reformerId: want }, NOW),
      () => book(ctx.newDb(), alumna(otra.id), { studentId: otra.id, classId: cls, reformerId: want }, NOW),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(PlaceTakenError);
    const en5 = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls), eq(booking.reformerId, want), inArray(booking.status, HOLDING)));
    expect(en5).toHaveLength(1);
    // La alumna sigue con un solo lugar en esa clase.
    const suyas = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls), eq(booking.studentId, a.id), inArray(booking.status, HOLDING)));
    expect(suyas).toHaveLength(1);
    // Quién se quedó con el reformer disputado, y lo que eso deja.
    const [suya] = await ctx.db.select({ reformerId: booking.reformerId }).from(booking).where(eq(booking.id, b.bookingId));
    const deLaOtra = await ctx.db
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls), eq(booking.studentId, otra.id), inArray(booking.status, HOLDING)));
    if (r[1].status === 'fulfilled') {
      // Ganó la reserva de la otra: la primera sigue en su reformer y a la otra le costó una clase.
      expect(en5[0].studentId).toBe(otra.id);
      expect(suya.reformerId).toBe(studio.reformers[2].id);
      expect(deLaOtra).toHaveLength(1);
      expect(await balanceOf(ctx.db, otra.pkg)).toBe(11);
    } else {
      // Ganó el cambio: la otra no quedó con reserva y su saldo no cambió.
      expect(en5[0].studentId).toBe(a.id);
      expect(suya.reformerId).toBe(want);
      expect(deLaOtra).toEqual([]);
      expect(await balanceOf(ctx.db, otra.pkg)).toBe(12);
    }
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
  });

  it('dos solicitudes de pausa del mismo paquete a la vez: queda una en revisión', async () => {
    const a = await withPackage('A6');
    const pedir = (db: typeof ctx.db, fromDate: string, toDate: string) => requestFreeze(db, alumna(a.id), { studentId: a.id, packageId: a.pkg, fromDate, toDate, reason: 'viaje' }, NOW);
    const r = await overlap(holdStudent(a.id), [() => pedir(ctx.db, '2026-12-01', '2026-12-03'), () => pedir(ctx.newDb(), '2026-12-05', '2026-12-06')]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(message(r.find((x) => x.status === 'rejected')!)).toBe('Ya tienes una solicitud en revisión.');
    const open = await ctx.db
      .select()
      .from(freezeRequest)
      .where(and(eq(freezeRequest.packageId, a.pkg), eq(freezeRequest.status, 'en_revision')));
    expect(open).toHaveLength(1);
  });

  it('retirar mientras el equipo la acepta: gana la primera, la otra se entera', async () => {
    const vencimiento = async (pkg: string) => (await ctx.db.select({ e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, pkg)))[0].e;
    const pedir = (who: { id: string; pkg: string }) => requestFreeze(ctx.db, alumna(who.id), { studentId: who.id, packageId: who.pkg, fromDate: '2026-12-01', toDate: '2026-12-03', reason: 'viaje' }, NOW);

    // El equipo primero.
    const a = await withPackage('A7');
    const ra = await pedir(a);
    const r1 = await overlap<unknown>(
      holdStudent(a.id),
      [
        () => resolveFreeze(ctx.db, SISTEMA, { requestId: ra.requestId, accept: true }, NOW),
        () => withdrawFreeze(ctx.newDb(), alumna(a.id), { studentId: a.id, requestId: ra.requestId }, NOW),
      ],
      { inOrder: true },
    );
    expect(r1[0].status).toBe('fulfilled');
    expect(message(r1[1])).toBe('Esa solicitud ya no está en revisión.');
    expect(await vencimiento(a.pkg)).toBe('2026-12-26');

    // Ella primero.
    const b = await withPackage('B7');
    const rb = await pedir(b);
    const r2 = await overlap<unknown>(
      holdStudent(b.id),
      [
        () => withdrawFreeze(ctx.db, alumna(b.id), { studentId: b.id, requestId: rb.requestId }, NOW),
        () => resolveFreeze(ctx.newDb(), SISTEMA, { requestId: rb.requestId, accept: true }, NOW),
      ],
      { inOrder: true },
    );
    expect(r2[0].status).toBe('fulfilled');
    expect(message(r2[1])).toBe('Esa solicitud ya no está en revisión.');
    expect(await vencimiento(b.pkg)).toBe('2026-12-23');
  });

  it('cancelar mientras el equipo acepta la pausa que incluye esa clase: la clase regresa una sola vez', async () => {
    const movimientos = async (bookingId: string) =>
      (await ctx.db.select({ r: creditMovement.reason }).from(creditMovement).where(eq(creditMovement.bookingId, bookingId))).map((m) => m.r).sort();
    const estado = async (requestId: string) => (await ctx.db.select({ s: freezeRequest.status }).from(freezeRequest).where(eq(freezeRequest.id, requestId)))[0].s;
    const vencimiento = async (pkg: string) => (await ctx.db.select({ e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, pkg)))[0].e;
    /** Una alumna con una clase reservada y una pausa en revisión que la incluye (solo ese día). */
    const preparar = async (name: string) => {
      const cls = await nextClass();
      const [{ date }] = await ctx.db.select({ date: classSession.localDate }).from(classSession).where(eq(classSession.id, cls));
      const who = await withPackage(name);
      const b = await book(ctx.db, alumna(who.id), { studentId: who.id, classId: cls }, NOW);
      const req = await requestFreeze(ctx.db, alumna(who.id), { studentId: who.id, packageId: who.pkg, fromDate: date, toDate: date, reason: 'viaje' }, NOW);
      return { who, b, req };
    };

    // Cancelar primero: ya tiene la clase y espera a la alumna; aceptar espera esa clase. Al aceptar ya no hay nada que regresar.
    const a = await preparar('A8');
    const r1 = await overlap<unknown>(
      holdStudent(a.who.id),
      [
        () => cancelBooking(ctx.db, alumna(a.who.id), { studentId: a.who.id, bookingId: a.b.bookingId }, NOW),
        () => resolveFreeze(ctx.newDb(), SISTEMA, { requestId: a.req.requestId, accept: true }, NOW),
      ],
      { inOrder: true },
    );
    expect(r1.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await movimientos(a.b.bookingId)).toEqual(['cancelacion', 'reserva']);
    expect(await balanceOf(ctx.db, a.who.pkg)).toBe(12);
    // La pausa sí quedó aceptada: un día, así que el vencimiento pasa del 23 al 24 de diciembre.
    expect(await estado(a.req.requestId)).toBe('aceptada');
    expect(await vencimiento(a.who.pkg)).toBe('2026-12-24');

    // Aceptar primero: ya tiene la clase y espera a la alumna; cancelar espera esa clase y la encuentra cancelada.
    const b = await preparar('B8');
    const r2 = await overlap<unknown>(
      holdStudent(b.who.id),
      [
        () => resolveFreeze(ctx.db, SISTEMA, { requestId: b.req.requestId, accept: true }, NOW),
        () => cancelBooking(ctx.newDb(), alumna(b.who.id), { studentId: b.who.id, bookingId: b.b.bookingId }, NOW),
      ],
      { inOrder: true },
    );
    expect(r2[0].status).toBe('fulfilled');
    expect(message(r2[1])).toBe('Esta reserva ya está cancelada.');
    expect(await movimientos(b.b.bookingId)).toEqual(['pausa', 'reserva']);
    expect(await balanceOf(ctx.db, b.who.pkg)).toBe(12);
    expect(await estado(b.req.requestId)).toBe('aceptada');
    expect(await vencimiento(b.who.pkg)).toBe('2026-12-24');
  });

  it('quitar la pausa mientras reserva una clase de esos días: lo que pase primero manda', async () => {
    const vencimiento = async (pkg: string) => (await ctx.db.select({ e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, pkg)))[0].e;
    const enPausa = async (who: { id: string; pkg: string }, classId: string) => {
      const [c] = await ctx.db.select({ d: classSession.localDate }).from(classSession).where(eq(classSession.id, classId));
      const r = await requestFreeze(ctx.db, alumna(who.id), { studentId: who.id, packageId: who.pkg, fromDate: c.d, toDate: c.d, reason: 'viaje' }, NOW);
      await resolveFreeze(ctx.db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
      return r.requestId;
    };

    // Quita primero: la clase ya no está en pausa y la reserva entra.
    const a = await withPackage('A8');
    const ca = await nextClass();
    const ra = await enPausa(a, ca);
    const r1 = await overlap<unknown>(
      holdStudent(a.id),
      [
        () => liftFreeze(ctx.db, alumna(a.id), { studentId: a.id, requestId: ra }, NOW),
        () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: ca }, NOW),
      ],
      { inOrder: true },
    );
    expect(r1.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await vencimiento(a.pkg)).toBe('2026-12-23');
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);

    // Reserva primero: ese día sigue en pausa y no hay clase; después la pausa se quita.
    const b = await withPackage('B8');
    const cb = await nextClass();
    const rb = await enPausa(b, cb);
    const r2 = await overlap<unknown>(
      holdStudent(b.id),
      [
        () => book(ctx.newDb(), alumna(b.id), { studentId: b.id, classId: cb }, NOW),
        () => liftFreeze(ctx.db, alumna(b.id), { studentId: b.id, requestId: rb }, NOW),
      ],
      { inOrder: true },
    );
    expect(message(r2[0])).toBe('No te quedan clases para este día.');
    expect(r2[1].status).toBe('fulfilled');
    expect(await vencimiento(b.pkg)).toBe('2026-12-23');
    expect(await balanceOf(ctx.db, b.pkg)).toBe(12);
  });

  it('quitar la pausa mientras reserva una clase después del vencimiento que quedaría: el tope ve la reserva o la reserva ve el vencimiento', async () => {
    const vencimiento = async (pkg: string) => (await ctx.db.select({ e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, pkg)))[0].e;
    // Vence el 23 de diciembre; la pausa del 18 al 20 lo recorre al 26. Al quitarla el 19 regresaría al 24.
    const conPausa = async (name: string) => {
      const who = await withPackage(name);
      const r = await requestFreeze(ctx.db, alumna(who.id), { studentId: who.id, packageId: who.pkg, fromDate: '2026-12-18', toDate: '2026-12-20', reason: 'viaje' }, NOW);
      await resolveFreeze(ctx.db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
      return { ...who, requestId: r.requestId };
    };
    const el19 = at('2026-12-19', '10:00');

    // Reserva primero la clase del 25: al quitar la pausa, el tope la ve y vence el 25.
    const a = await conPausa('A11');
    const ca = await makeClass(ctx.db, studio, '2026-12-25', '19:00');
    const r1 = await overlap<unknown>(
      holdStudent(a.id),
      [
        () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: ca }, el19),
        () => liftFreeze(ctx.db, alumna(a.id), { studentId: a.id, requestId: a.requestId }, el19),
      ],
      { inOrder: true },
    );
    expect(r1.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((r1[1] as PromiseFulfilledResult<unknown>).value).toEqual({ ok: true, newExpiry: '2026-12-25' });
    expect(await vencimiento(a.pkg)).toBe('2026-12-25');

    // Quita primero: vence el 24 y la clase del 25 ya queda fuera.
    const b = await conPausa('B11');
    const cb = await makeClass(ctx.db, studio, '2026-12-25', '20:00');
    const r2 = await overlap<unknown>(
      holdStudent(b.id),
      [
        () => liftFreeze(ctx.db, alumna(b.id), { studentId: b.id, requestId: b.requestId }, el19),
        () => book(ctx.newDb(), alumna(b.id), { studentId: b.id, classId: cb }, el19),
      ],
      { inOrder: true },
    );
    expect(r2[0].status).toBe('fulfilled');
    expect(r2[1].status).toBe('rejected');
    expect(await vencimiento(b.pkg)).toBe('2026-12-24');
    expect(await balanceOf(ctx.db, b.pkg)).toBe(12);

    // Reserva primero y la ventana le decía el 24: no se quita y le dice la fecha nueva.
    const c = await conPausa('C11');
    const cc = await makeClass(ctx.db, studio, '2026-12-25', '21:00');
    const r3 = await overlap<unknown>(
      holdStudent(c.id),
      [
        () => book(ctx.newDb(), alumna(c.id), { studentId: c.id, classId: cc }, el19),
        () => liftFreeze(ctx.db, alumna(c.id), { studentId: c.id, requestId: c.requestId, expectedExpiry: '2026-12-24' }, el19),
      ],
      { inOrder: true },
    );
    expect(r3.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((r3[1] as PromiseFulfilledResult<unknown>).value).toEqual({ ok: false, reason: 'fecha_cambio', newExpiry: '2026-12-25' });
    expect(await vencimiento(c.pkg)).toBe('2026-12-26');
  });

  it('quitar la pausa mientras la lista de espera le ofrece un lugar después del vencimiento que queda: la oferta espera y ve el vencimiento nuevo', async () => {
    // Vence el 23 de diciembre; la pausa del 18 al 20 lo recorre al 26. Al quitarla el 19 regresa al 24.
    const who = await withPackage('A12');
    const r = await requestFreeze(ctx.db, alumna(who.id), { studentId: who.id, packageId: who.pkg, fromDate: '2026-12-18', toDate: '2026-12-20', reason: 'viaje' }, NOW);
    await resolveFreeze(ctx.db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const el19 = at('2026-12-19', '10:00');
    // Espera en la clase llena del 25, que su paquete cubre mientras sigue en pausa.
    const x = await makeClass(ctx.db, studio, '2026-12-25', '18:00');
    const [primera] = await fillClass(ctx.db, x, at('2026-12-19', '08:00'));
    const { entryId } = await joinWaitlist(ctx.db, alumna(who.id), { studentId: who.id, classId: x }, at('2026-12-19', '08:00'));

    // Otra conexión tiene su paquete: quitar la pausa se detiene al guardar el vencimiento, ya con el tope leído.
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    let held!: () => void;
    const holding = new Promise<void>((res) => (held = res));
    const holder = ctx.newDb().transaction(async (tx) => {
      await tx.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.id, who.pkg)).for('update');
      held();
      await gate;
    });
    await holding;
    const lift = liftFreeze(ctx.db, alumna(who.id), { studentId: who.id, requestId: r.requestId }, el19).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    await lockWaiters(1);
    // Mientras tanto otra cancela en esa clase: el lugar se le ofrece si su paquete lo cubre. Sin la clase bloqueada por
    // quitar la pausa, la cancelación termina ya, con el vencimiento de la pausa; con ella, espera a que se guarde el nuevo.
    let cancelada = false;
    const cancel = cancelBooking(ctx.newDb(), alumna(primera.studentId), { studentId: primera.studentId, bookingId: primera.bookingId }, el19).finally(() => {
      cancelada = true;
    });
    const deadline = Date.now() + 15_000;
    for (;;) {
      if (cancelada) break;
      const w = await ctx.db.execute(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock'`);
      if ((w.rows[0] as { n: number }).n >= 2) break;
      if (Date.now() > deadline) throw new Error('La cancelación no terminó ni esperó el candado');
      await new Promise((res) => setTimeout(res, 25));
    }
    release();
    await holder;
    expect(await lift).toEqual({ ok: true, value: { ok: true, newExpiry: '2026-12-24' } });
    await cancel;
    // La clase del 25 ya queda fuera de su paquete: no se le aparta el lugar (sigue esperando).
    const [e] = await ctx.db.select({ status: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, entryId));
    expect(e.status).toBe('esperando');
  });

  it('«Quitar la pausa» tocado dos veces a la vez, ya empezada: el vencimiento regresa una sola vez', async () => {
    const a = await withPackage('A9');
    const r = await requestFreeze(ctx.db, alumna(a.id), { studentId: a.id, packageId: a.pkg, fromDate: '2026-11-24', toDate: '2026-11-28', reason: 'viaje' }, NOW);
    await resolveFreeze(ctx.db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    // Vence el 28 de diciembre. El 26 de noviembre la pausa ya empezó: regresan 3 días (26, 27 y 28).
    const el26 = at('2026-11-26', '10:00');
    const lift = (db: typeof ctx.db) => () => liftFreeze(db, alumna(a.id), { studentId: a.id, requestId: r.requestId }, el26);
    const res = await overlap<unknown>(holdStudent(a.id), [lift(ctx.db), lift(ctx.newDb())]);
    expect(res.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(res.map(message).filter(Boolean)).toEqual(['Esa pausa ya no está en curso.']);
    const [p] = await ctx.db.select({ e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, a.pkg));
    expect(p.e).toBe('2026-12-25');
    const [q] = await ctx.db.select().from(freezeRequest).where(eq(freezeRequest.id, r.requestId));
    expect(q).toMatchObject({ status: 'aceptada', toDate: '2026-11-25', liftedAt: el26 });
  });

  it('dos reservas a la vez con la última clase del primero: una la toma, la otra usa el de la fila, que empieza hoy', async () => {
    const id = await makeStudent(ctx.db, 'A10');
    const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '3' }, NOW);
    const b = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    await book(ctx.db, alumna(id), { studentId: id, classId: await nextClass() }, NOW);
    await book(ctx.db, alumna(id), { studentId: id, classId: await nextClass() }, NOW);
    const [c1, c2] = [await nextClass(), await nextClass()];
    const res = await overlap<{ packageId: string }>(holdStudent(id), [
      () => book(ctx.db, alumna(id), { studentId: id, classId: c1 }, NOW),
      () => book(ctx.newDb(), alumna(id), { studentId: id, classId: c2 }, NOW),
    ]);
    expect(res.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(res.map((r) => (r.status === 'fulfilled' ? r.value.packageId : null)).sort()).toEqual([a, b].sort());
    expect(await balanceOf(ctx.db, a)).toBe(0);
    expect(await balanceOf(ctx.db, b)).toBe(11);
    const [p] = await ctx.db.select({ s: studentPackage.startsOn, e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, b));
    expect(p).toEqual({ s: '2026-11-23', e: '2026-12-23' });
  });

  it('dar un paquete mientras reserva la última clase del que tiene: de cualquier forma, el nuevo empieza hoy', async () => {
    const id = await makeStudent(ctx.db, 'B10');
    await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: 'muestra' }, NOW);
    const cls = await nextClass();
    const res = await overlap<unknown>(holdStudent(id), [
      () => book(ctx.db, alumna(id), { studentId: id, classId: cls }, NOW),
      () => grantPackage(ctx.newDb(), SISTEMA, { studentId: id, typeKey: '12' }, NOW),
    ]);
    expect(res.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    const nuevo = res[1].status === 'fulfilled' ? (res[1].value as string) : '';
    const [p] = await ctx.db.select({ s: studentPackage.startsOn, e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, nuevo));
    expect(p).toEqual({ s: '2026-11-23', e: '2026-12-23' });
  });
});
