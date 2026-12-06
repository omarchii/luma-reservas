import { and, eq, gt, gte, inArray, lte, max } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, freezeRequest, studentPackage, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { HOLDING, SIN_MARCA, addMovement, assertActsFor, assertStudio, inBookingTx, loadPackages, lockClasses, lockStudent, notifyStudent, usedThatDay, type BookingActor, type StudioActor } from './core';
import { REASON_NOTE_MAX, acceptProblem, apartadosPorPaquete, freezeProblem, liftPreview, pausedDays, spanDays, topeFila } from './decide';
import { acomodarFila, enFila, fechasEnFila, pasarAlDeAdelante, reservasEnFila } from './fila';
import { notices } from './notices';
import { expireDueOffers, offerFreePlaces, retryOffers } from './offers';
import { getBookingRules } from './rules';
import { addDays, isRealDate, studioDate } from './time';

export const FREEZE_REASONS = ['viaje', 'enfermedad', 'otro'] as const;
export type FreezeReason = (typeof FREEZE_REASONS)[number];

/**
 * El texto de «Otro», limpio: obligatorio con «Otro» y descartado con los demás motivos.
 * Puede traer algo de salud: nunca se escribe en la bitácora ni en el registro, y los errores no lo repiten.
 */
function cleanReasonNote(reason: FreezeReason, note: string | null | undefined): string | null {
  if (reason !== 'otro') return null;
  const clean = (note ?? '').trim();
  if (!clean) throw new UserFacingError('Cuéntanos en pocas palabras por qué.');
  // Por letras, como `char_length` de Postgres (un emoji cuenta una).
  if ([...clean].length > REASON_NOTE_MAX) throw new UserFacingError(`Escríbelo en ${REASON_NOTE_MAX} letras o menos.`);
  return clean;
}

const NOT_IN_REVIEW = 'Esa solicitud ya no está en revisión.';

/**
 * Los días que de verdad se pausan al aceptar: de la fecha que pidió, o de hoy si esa ya pasó, a la última.
 * Los días que ya pasaron no se pausan: lo que tomó en ellos se queda y no se recorre el vencimiento por ellos
 * (es lo mismo que obtendría si la pidiera otra vez hoy). Si `from` queda después de `to`, ya pasaron todos.
 */
export function effectiveSpan(req: { fromDate: string; toDate: string }, today: string): { from: string; to: string } {
  return { from: req.fromDate < today ? today : req.fromDate, to: req.toDate };
}

/** Pedir una pausa (regla 8). Queda en revisión; mientras, nada cambia. Devuelve cuántos días son y cuándo vencería. */
export async function requestFreeze(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; packageId: string; fromDate: string; toDate: string; reason: FreezeReason; reasonNote?: string | null },
  now: Date,
): Promise<{ requestId: string; days: number; newExpiry: string }> {
  assertActsFor(actor, input.studentId, 'No encontramos ese paquete.');
  if (!FREEZE_REASONS.includes(input.reason)) throw new UserFacingError('Elige un motivo.');
  const reasonNote = cleanReasonNote(input.reason, input.reasonNote);
  if (!isRealDate(input.fromDate) || !isRealDate(input.toDate)) throw new UserFacingError('Revisa las fechas.');
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    await lockStudent(tx, input.studentId);
    const pkg = (await loadPackages(tx, input.studentId)).find((p) => p.id === input.packageId);
    if (!pkg) throw new UserFacingError('No encontramos ese paquete.');
    const open = await tx
      .select({ id: freezeRequest.id })
      .from(freezeRequest)
      .where(and(eq(freezeRequest.packageId, pkg.id), eq(freezeRequest.status, 'en_revision')));
    // Una por paquete (H1): una aceptada la gasta aunque la haya quitado; retirada o no aceptada, no.
    const used = await tx
      .select({ id: freezeRequest.id })
      .from(freezeRequest)
      .where(and(eq(freezeRequest.packageId, pkg.id), inArray(freezeRequest.status, ['aceptada', 'quitada'])))
      .limit(1);
    const today = studioDate(now);
    const problem = freezeProblem(
      { pkg, from: input.fromDate, to: input.toDate, today, usedDays: pausedDays(pkg), hasOpen: open.length > 0, usada: used.length > 0, enFila: enFila(pkg, today) },
      rules,
    );
    if (problem) throw new UserFacingError(problem);
    const [row] = await tx
      .insert(freezeRequest)
      .values({ packageId: pkg.id, studentId: input.studentId, fromDate: input.fromDate, toDate: input.toDate, reason: input.reason, reasonNote, createdAt: now })
      .returning({ id: freezeRequest.id });
    const days = spanDays(input.fromDate, input.toDate);
    return { requestId: row.id, days, newExpiry: addDays(pkg.expiresOn, days) };
  });
}

/** Retirar una solicitud que sigue en revisión. */
export async function withdrawFreeze(db: Db, actor: BookingActor, input: { studentId: string; requestId: string }, now: Date): Promise<void> {
  assertActsFor(actor, input.studentId, NOT_IN_REVIEW);
  await inBookingTx(db, async (tx) => {
    await lockStudent(tx, input.studentId);
    const [req] = isUuid(input.requestId)
      ? await tx
          .select()
          .from(freezeRequest)
          .where(and(eq(freezeRequest.id, input.requestId), eq(freezeRequest.studentId, input.studentId)))
          .for('no key update')
      : [];
    if (!req || req.status !== 'en_revision') throw new UserFacingError(NOT_IN_REVIEW);
    await tx.update(freezeRequest).set({ status: 'retirada', decidedAt: now }).where(eq(freezeRequest.id, req.id));
  });
}

const NOT_LIFTABLE = 'Esa pausa ya no está en curso.';

/**
 * El tope de «Quitar la pausa» (decidido por el usuario el 2026-12-04): la fecha más tardía entre sus clases en pie
 * con ese paquete y los lugares que la lista de espera le aparta con él, o null. La usan `liftFreeze` (con la alumna
 * bloqueada) y Mis clases (`venceSiQuita`), para que la ventana diga la misma fecha que se guarda.
 * - En pie = `HOLDING` (reservada, tomada o falta), como `fechasEnFila`: las canceladas (a tiempo, tarde o por el
 *   estudio) no cuentan. Las tomadas y las faltas son de hoy o de antes y el vencimiento que queda nunca es antes de
 *   hoy, así que no lo mueven; se cuentan para que valga lo mismo que la fila.
 * - Un lugar apartado es una oferta `ofrecida` que no ha vencido a la hora `now` (la misma cuenta que `couldTake`; al
 *   tomarla, `acceptOffer` también compara con `now`). Una oferta no guarda paquete: se le cuenta al que le toca con el
 *   reparto de la lista de espera (`apartadosPorPaquete`, el mismo de `pickPackageAfterHolds`), con los paquetes como
 *   están ahora, todavía en pausa, que es como se decidió ofrecérselo. Así, al quitar la pausa, todavía lo puede tomar.
 *   Si lo deja pasar, se queda con esos días.
 * - Un lugar apartado a un paquete en fila detrás de este tampoco debe quedar fuera cuando la fila se recorra con el
 *   vencimiento nuevo (`topeFila`, con la misma cuenta que `acomodarFila`). Las clases reservadas de la fila no hace
 *   falta contarlas: `filaFechas` ya las cubre al recorrerla.
 * Solo puede atrasar el vencimiento nuevo, y `liftPreview` nunca lo deja pasar del que tiene con la pausa puesta.
 */
export async function topeAlQuitar(db: DbOrTx, studentId: string, packageId: string, now: Date): Promise<string | null> {
  const [row] = await db
    .select({ last: max(classSession.localDate) })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.packageId, packageId), inArray(booking.status, HOLDING)));
  let tope = row?.last ?? null;
  const holds = await db
    .select({ localDate: classSession.localDate })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now)))
    .orderBy(classSession.startsAt);
  if (holds.length === 0) return tope;
  const rules = await getBookingRules(db);
  const pkgs = await loadPackages(db, studentId);
  const today = studioDate(now);
  const dates = holds.map((h) => h.localDate);
  const usedByDate: Record<string, Record<string, number>> = {};
  for (const d of new Set(dates)) usedByDate[d] = await usedThatDay(db, studentId, d, rules);
  const booked = await fechasEnFila(db, studentId, pkgs, today);
  const apartados = apartadosPorPaquete(pkgs, usedByDate, dates, rules, today, booked);
  for (const d of [...apartados.filter((a) => a.packageId === packageId).map((a) => a.date), topeFila(pkgs, packageId, apartados, today, booked)]) {
    if (d && (!tope || d > tope)) tope = d;
  }
  return tope;
}

/** Las clases que todavía no empiezan donde la alumna espera o tiene un lugar apartado: ahí se le puede ofrecer uno. */
async function clasesEnEspera(tx: Tx, studentId: string, now: Date): Promise<string[]> {
  const rows = await tx
    .select({ classId: waitlistEntry.classId })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(eq(waitlistEntry.studentId, studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida']), gt(classSession.startsAt, now)));
  return rows.map((r) => r.classId);
}

/**
 * Entre la lectura de qué clases bloquear y el bloqueo de la alumna apareció algo en una clase sin bloquear.
 * Lleva el código de Postgres «no se pudieron ordenar» (40001): `inBookingTx` deshace todo y vuelve a empezar.
 */
class LockSetChanged extends Error {
  readonly code = '40001';
  constructor() {
    super('Cambiaron las clases de la alumna mientras se bloqueaban.');
    this.name = 'LockSetChanged';
  }
}

/** Lo que devuelve «Quitar la pausa». `fecha_cambio`: la fecha que vio ya no es la que quedaría; no se quitó nada. */
export type LiftResult = { ok: true; newExpiry: string } | { ok: false; reason: 'fecha_cambio'; newExpiry: string };

/**
 * «Quitar la pausa» (regla 8): la alumna dueña (o el equipo) quita una pausa aceptada que todavía no termina.
 * Si no ha empezado (o empieza hoy) se quita entera y queda `quitada`; si ya empezó, sigue `aceptada` y termina ayer.
 * El vencimiento regresa los días que no usó (`liftPreview`), pero nunca antes de su última clase en pie con ese paquete
 * o lugar que le aparta la lista de espera (el tope, `topeAlQuitar`, decidido por el usuario el 2026-12-04): ninguna
 * reservada queda fuera. Cuenta como usada (H1). Las clases que canceló la pausa no vuelven solas, y no deja aviso en la
 * bandeja: lo hizo ella. Con la alumna bloqueada: tocar dos veces la mueve una vez. El paquete que espera en fila detrás
 * se adelanta con el vencimiento (regla 1). Bloquea antes las clases donde espera o tiene un lugar apartado (como
 * `resolveFreeze`): una oferta se hace siempre con su clase bloqueada, así que la que llega a la vez ya está (y cuenta
 * para el tope) o espera a que esto termine y ve el vencimiento nuevo.
 * `expectedExpiry`: la fecha que le dijo la ventana (`venceSiQuita`). Si ya no es la que quedaría (reservó en otra
 * pestaña mientras tanto), no se quita nada y se devuelve la nueva (`fecha_cambio`, decidido por el usuario el
 * 2026-12-04): la ventana se la enseña y ella confirma otra vez. Sin ella (el equipo) no se compara.
 */
export async function liftFreeze(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; requestId: string; expectedExpiry?: string },
  now: Date,
): Promise<LiftResult> {
  assertActsFor(actor, input.studentId, NOT_LIFTABLE);
  const today = studioDate(now);
  return inBookingTx(db, async (tx): Promise<LiftResult> => {
    // Las clases, antes que a la alumna (el orden de siempre): una lectura sin bloqueo que se comprueba abajo.
    const classes = await lockClasses(tx, await clasesEnEspera(tx, input.studentId, now));
    await lockStudent(tx, input.studentId);
    // Ya con ella bloqueada nadie la anota en otra lista (`joinWaitlist` también la bloquea): si apareció una en una
    // clase sin bloquear, se vuelve a empezar.
    if ((await clasesEnEspera(tx, input.studentId, now)).some((id) => !classes.has(id))) throw new LockSetChanged();
    // Solo lo que usa: el texto de «Otro» (`reasonNote`) puede traer algo de salud y aquí no hace falta.
    const [req] = isUuid(input.requestId)
      ? await tx
          .select({
            id: freezeRequest.id,
            packageId: freezeRequest.packageId,
            status: freezeRequest.status,
            fromDate: freezeRequest.fromDate,
            toDate: freezeRequest.toDate,
            liftedAt: freezeRequest.liftedAt,
          })
          .from(freezeRequest)
          .where(and(eq(freezeRequest.id, input.requestId), eq(freezeRequest.studentId, input.studentId)))
          .for('no key update')
      : [];
    // Ya quitada (entera o la segunda vez que toca), todavía en revisión o ya terminada: no hay nada que quitar.
    if (!req || req.status !== 'aceptada' || req.liftedAt || req.toDate < today) throw new UserFacingError(NOT_LIFTABLE);
    const pkg = (await loadPackages(tx, input.studentId)).find((p) => p.id === req.packageId);
    if (!pkg) throw new UserFacingError(NOT_LIFTABLE);
    // Con la alumna bloqueada: una reserva que entra a la vez ya está (cuenta para el tope) o espera a que esto termine.
    const tope = await topeAlQuitar(tx, input.studentId, pkg.id, now);
    const { newExpiry, entera } = liftPreview(pkg, { from: req.fromDate, to: req.toDate }, today, tope);
    if (input.expectedExpiry !== undefined && input.expectedExpiry !== newExpiry) return { ok: false, reason: 'fecha_cambio', newExpiry };
    await tx.update(studentPackage).set({ expiresOn: newExpiry }).where(eq(studentPackage.id, pkg.id));
    await tx
      .update(freezeRequest)
      .set(entera ? { status: 'quitada', liftedAt: now } : { toDate: addDays(today, -1), liftedAt: now })
      .where(eq(freezeRequest.id, req.id));
    // Regla 1: el vencimiento regresó; el de la fila se adelanta con él (nunca antes de sus clases reservadas).
    await acomodarFila(tx, input.studentId, today);
    return { ok: true, newExpiry };
  });
}

/**
 * Lo que la alumna tiene en pie en clases de esos días que todavía no empiezan: sus reservas (de cualquier paquete)
 * y sus lugares en la fila. Las clases que ya empezaron no se tocan.
 */
async function liveInSpan(tx: Tx, studentId: string, span: { from: string; to: string }, now: Date) {
  const inSpan = and(gte(classSession.localDate, span.from), lte(classSession.localDate, span.to), gt(classSession.startsAt, now));
  const bookings = await tx
    .select({ id: booking.id, classId: booking.classId, packageId: booking.packageId })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'reservada'), inSpan));
  const entries = await tx
    .select({ id: waitlistEntry.id, classId: waitlistEntry.classId, status: waitlistEntry.status })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(eq(waitlistEntry.studentId, studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida']), inSpan));
  return { bookings, entries };
}

/**
 * El equipo acepta o no una pausa (2B; en el 2a, las pruebas).
 * Al aceptarse: el vencimiento se recorre esos días; sus reservas de esas fechas se cancelan y regresan al paquete con el
 * que las tomó, sea cual sea (tarea 29, decidido por el usuario el 2026-12-04; antes solo las de este paquete); la
 * alumna sale de las listas de espera de esos días y cada lugar que deja se ofrece a su fila. El paquete que espera en
 * fila detrás se recorre con él (regla 1) y las clases suyas que caen en el vencimiento nuevo pasan a este, si las puede
 * tomar (`pasarAlDeAdelante`).
 * Si la pausa ya empezó, cuenta desde hoy (`effectiveSpan`); si ya pasó entera, no se acepta.
 * Solo el equipo o el sistema: una alumna nunca resuelve una pausa, ni la suya.
 * Al aceptarla devuelve cuántas reservas regresaron (`regresaron`).
 */
export async function resolveFreeze(
  db: Db,
  actor: StudioActor,
  input: { requestId: string; accept: boolean; note?: string },
  now: Date,
): Promise<{ status: 'aceptada'; regresaron: number } | { status: 'no_aceptada' }> {
  assertStudio(actor, 'No encontramos esa solicitud.');
  const [seen] = isUuid(input.requestId)
    ? await db.select({ id: freezeRequest.id, studentId: freezeRequest.studentId, fromDate: freezeRequest.fromDate, toDate: freezeRequest.toDate }).from(freezeRequest).where(eq(freezeRequest.id, input.requestId))
    : [];
  if (!seen) throw new UserFacingError('No encontramos esa solicitud.');
  const today = studioDate(now);
  const span = effectiveSpan(seen, today);
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    // Qué clases bloquear (antes que a la alumna): una lectura sin bloqueo que se comprueba abajo, ya con ella bloqueada.
    // Las de esos días (sus reservas de cualquier paquete y sus listas) y las de sus reservas en fila, que pueden pasar
    // al de adelante (tarea 29).
    const toLock = input.accept && span.from <= span.to ? await liveInSpan(tx, seen.studentId, span, now) : { bookings: [], entries: [] };
    const filaToLock = input.accept && span.from <= span.to ? await reservasEnFila(tx, seen.studentId, now) : [];
    const classes = await lockClasses(tx, [...toLock.bookings, ...toLock.entries, ...filaToLock].map((x) => x.classId));
    await lockStudent(tx, seen.studentId);
    const [req] = await tx.select().from(freezeRequest).where(eq(freezeRequest.id, seen.id)).for('no key update');
    if (!req || req.status !== 'en_revision') throw new UserFacingError(NOT_IN_REVIEW);
    const decided = { decidedBy: actor.kind === 'equipo' ? actor.id : null, decidedAt: now };

    if (!input.accept) {
      await tx
        .update(freezeRequest)
        .set({ status: 'no_aceptada', teamNote: input.note?.trim() || null, ...decided })
        .where(eq(freezeRequest.id, req.id));
      await notifyStudent(tx, req.studentId, notices.pausaNoAceptada(req.id));
      return { status: 'no_aceptada' as const };
    }

    const pkgs = await loadPackages(tx, req.studentId);
    const pkg = pkgs.find((p) => p.id === req.packageId);
    if (!pkg) throw new UserFacingError('No encontramos ese paquete.');
    // Se revisa otra vez lo que pudo cambiar desde que la pidió (lo mismo que ve el panel: `acceptProblem`), con H1.
    const used = await tx
      .select({ id: freezeRequest.id })
      .from(freezeRequest)
      .where(and(eq(freezeRequest.packageId, pkg.id), inArray(freezeRequest.status, ['aceptada', 'quitada'])))
      .limit(1);
    const problem = acceptProblem({ ...pkg, usada: used.length > 0 }, span, today, rules);
    if (problem) throw new UserFacingError(problem);
    const days = spanDays(span.from, span.to);

    // Ya con la alumna bloqueada nadie le agrega nada: si algo cayó en una clase que no se bloqueó, se vuelve a empezar.
    const live = await liveInSpan(tx, req.studentId, span, now);
    const fila = await reservasEnFila(tx, req.studentId, now);
    if ([...live.bookings, ...live.entries, ...fila].some((x) => !classes.has(x.classId))) throw new LockSetChanged();

    const newExpiry = addDays(pkg.expiresOn, days);
    await tx.update(studentPackage).set({ expiresOn: newExpiry }).where(eq(studentPackage.id, pkg.id));
    await tx
      .update(freezeRequest)
      .set({ status: 'aceptada', fromDate: span.from, ...decided })
      .where(eq(freezeRequest.id, req.id));

    // Las clases donde suelta un lugar (una reserva o una oferta): ahí el lugar pasa a la fila.
    const freed = new Set(live.entries.filter((e) => e.status === 'ofrecida').map((e) => e.classId));
    // Cuántas regresaron de verdad: la pantalla lo dice («Regresaron 3»), aunque cambiara desde que leyó la lista
    // (casos de Fable del panel, 13).
    let regresaron = 0;
    // Sus reservas de esos días, de cualquier paquete (tarea 29): cada una regresa al paquete con el que la tomó.
    for (const b of live.bookings) {
      const suyo = pkgs.find((p) => p.id === b.packageId);
      if (!suyo) continue;
      // Solo si seguía en pie: la clase regresa una sola vez.
      const [done] = await tx
        .update(booking)
        .set({ status: 'cancelada', cancelledAt: now, updatedAt: now, ...SIN_MARCA })
        .where(and(eq(booking.id, b.id), eq(booking.status, 'reservada')))
        .returning({ id: booking.id });
      if (done) {
        await addMovement(tx, actor, { pkg: suyo, studentId: req.studentId, delta: 1, reason: 'pausa', bookingId: b.id });
        freed.add(b.classId);
        regresaron++;
      }
    }
    if (live.entries.length > 0) {
      await tx
        .update(waitlistEntry)
        .set({ status: 'retirada', updatedAt: now })
        .where(
          inArray(
            waitlistEntry.id,
            live.entries.map((e) => e.id),
          ),
        );
    }
    // Regla 1 y tarea 29: el vencimiento se recorrió; el que espera en fila detrás se recorre con él y sus clases que
    // caen en el vencimiento nuevo pasan a este si las puede tomar. Termina con la fila acomodada.
    await pasarAlDeAdelante(tx, actor, req.studentId, pkg.id, rules, now);
    // En cada clase bloqueada se vencen primero las ofertas que ya pasaron de su hora, aunque el reloj no haya pasado.
    for (const cls of classes.values()) await expireDueOffers(tx, cls, rules, now);
    // Cada lugar que deja se ofrece a su fila (regla 7). Donde solo esperaba no suelta nada: por turnos se reintenta,
    // como en el 2a; para todas no se vuelve a avisar (2e-espera, lectura 17). Todas esas clases ya están bloqueadas.
    for (const classId of new Set([...live.bookings, ...live.entries].map((x) => x.classId))) {
      const cls = classes.get(classId);
      if (cls) await (freed.has(classId) ? offerFreePlaces : retryOffers)(tx, cls, rules, now);
    }
    await notifyStudent(tx, req.studentId, notices.pausaAceptada(req.id, span.from, span.to, newExpiry));
    return { status: 'aceptada' as const, regresaron };
  });
}
