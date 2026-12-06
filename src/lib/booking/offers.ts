import { and, eq, gt, inArray, lte, ne } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { classSession, reformer, student, studentNotification, waitlistEntry } from '@/db/schema';
import { isUuid } from '@/lib/validation';
import { chooseReformer, classLabel, freeReformers, inBookingTx, loadPackages, lockClass, notifyStudent, usedThatDay, type ClassRow } from './core';
import { bookingWindow, modoEspera, pickPackageAfterHolds } from './decide';
import { fechasEnFila } from './fila';
import { notices, tiempoKey, type ClassLabel } from './notices';
import { getBookingRules, type BookingRules } from './rules';
import { studioDate } from './time';

export type EntryRow = typeof waitlistEntry.$inferSelect;

/**
 * ¿Podría tomar un lugar en esta clase? Tiene que tener clase disponible para ese día contando, como si ya
 * estuvieran reservados, los lugares que se le ofrecieron en otras clases y que siguen en pie.
 * Así una alumna con una sola clase no aparta lugares en varias clases a la vez.
 * Una cuenta desactivada no toma lugares: se la salta.
 */
async function couldTake(tx: Tx, studentId: string, cls: ClassRow, rules: BookingRules, now: Date): Promise<boolean> {
  const [who] = await tx.select({ active: student.active }).from(student).where(eq(student.id, studentId));
  if (!who?.active) return false;
  const holds = await tx
    .select({ localDate: classSession.localDate })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now), ne(waitlistEntry.classId, cls.id)))
    .orderBy(classSession.startsAt);
  const dates = holds.map((h) => h.localDate);
  const usedByDate: Record<string, Record<string, number>> = {};
  for (const d of new Set([cls.localDate, ...dates])) usedByDate[d] = await usedThatDay(tx, studentId, d, rules);
  const pkgs = await loadPackages(tx, studentId);
  const today = studioDate(now);
  return pickPackageAfterHolds(pkgs, cls.localDate, usedByDate, dates, rules, today, await fechasEnFila(tx, studentId, pkgs, today)) !== null;
}

/**
 * Para todas (2e-espera, lectura 17): sin apartar nada, avisa a cada una de la fila que podría tomar el lugar
 * (`couldTake`); es de quien lo reserve primero. A las que ya salieron de la fila no les llega. Con la clase ya bloqueada.
 */
async function avisarATodas(tx: Tx, cls: ClassRow, rules: BookingRules, now: Date): Promise<void> {
  if ((await freeReformers(tx, cls.id)).length === 0) return;
  const waiting = await tx
    .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'esperando')))
    .orderBy(waitlistEntry.position);
  let label: ClassLabel | null = null;
  for (const w of waiting) {
    if (!(await couldTake(tx, w.studentId, cls, rules, now))) continue;
    label ??= await classLabel(tx, cls);
    await notifyStudent(tx, w.studentId, notices.lugarParaTodas(w.id, cls.id, label, now));
  }
}

/**
 * Regla 7: por turnos, aparta cada lugar libre para la primera de la fila que pueda tomarlo (`couldTake`); a las que
 * no pueden se las salta y siguen esperando. La oferta dura `esperaMinutosOferta`, pero nunca pasa de la hora en que
 * empieza la clase. Cerca de la clase, o siempre con «sin turnos» (`modoEspera`), no aparta: avisa a todas
 * (`avisarATodas`), solo si la reserva sigue abierta (`bookingWindow`). Con la clase ya bloqueada. Devuelve cuántas
 * ofertas hizo (para todas, ninguna).
 */
export async function offerFreePlaces(tx: Tx, cls: ClassRow, rules: BookingRules, now: Date): Promise<number> {
  if (cls.status !== 'programada' || now.getTime() >= cls.startsAt.getTime()) return 0;
  if (modoEspera(cls.startsAt, now, rules) === 'todas') {
    // Con la reserva ya cerrada (`cierraMinutos`) nadie podría tomarlo: no se avisa. Por turnos sí se aparta (lectura 9.2).
    if (bookingWindow(cls.startsAt, now, rules) === 'abierta') await avisarATodas(tx, cls, rules, now);
    return 0;
  }
  const expiresAt = new Date(Math.min(now.getTime() + rules.esperaMinutosOferta * 60_000, cls.startsAt.getTime()));
  let made = 0;
  for (;;) {
    const free = await freeReformers(tx, cls.id);
    if (free.length === 0) return made;
    const waiting = await tx
      .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'esperando')))
      .orderBy(waitlistEntry.position);
    let next: { id: string; studentId: string } | undefined;
    for (const w of waiting) {
      if (await couldTake(tx, w.studentId, cls, rules, now)) {
        next = w;
        break;
      }
    }
    if (!next) return made;
    await tx
      .update(waitlistEntry)
      .set({ status: 'ofrecida', reformerId: free[0].id, offeredAt: now, offerExpiresAt: expiresAt, updatedAt: now })
      .where(eq(waitlistEntry.id, next.id));
    await notifyStudent(tx, next.studentId, notices.lugarLiberado(next.id, cls.id, await classLabel(tx, cls), expiresAt, now));
    made++;
  }
}

/**
 * Cuando no se liberó ningún lugar (cambiar de reformer, reservar el que se le apartó, salir de una fila donde solo
 * esperaba): por turnos vuelve a intentar ofrecer, como en el 2a; para todas no avisa otra vez, porque el aviso es
 * uno por cada lugar que se libera (2e-espera, lectura 17). Con la clase ya bloqueada.
 */
export async function retryOffers(tx: Tx, cls: ClassRow, rules: BookingRules, now: Date): Promise<number> {
  return modoEspera(cls.startsAt, now, rules) === 'turnos' ? offerFreePlaces(tx, cls, rules, now) : 0;
}

/** Se le acabó el tiempo a una oferta: se le avisa y el lugar pasa a la siguiente. Con la clase ya bloqueada. */
export async function expireOffer(tx: Tx, entry: Pick<EntryRow, 'id' | 'studentId'>, cls: ClassRow, rules: BookingRules, now: Date) {
  await tx.update(waitlistEntry).set({ status: 'vencida', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
  await notifyStudent(tx, entry.studentId, notices.tiempoAcabado(entry.id, cls.id, await classLabel(tx, cls)));
  await offerFreePlaces(tx, cls, rules, now);
}

/**
 * Vence, como lo haría el reloj, cada oferta de la clase a la que ya se le acabó el tiempo: aviso y el lugar
 * a la siguiente. Con la clase ya bloqueada. Si la clase ya empezó o se canceló no hace nada: cerrar la lista
 * al empezar es otro paso, y ese no avisa. Devuelve cuántas venció.
 */
export async function expireDueOffers(tx: Tx, cls: ClassRow, rules: BookingRules, now: Date): Promise<number> {
  if (cls.status !== 'programada' || now.getTime() >= cls.startsAt.getTime()) return 0;
  const due = await tx
    .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'ofrecida'), lte(waitlistEntry.offerExpiresAt, now)))
    .orderBy(waitlistEntry.position);
  for (const e of due) await expireOffer(tx, e, cls, rules, now);
  return due.length;
}

/**
 * Antes de una operación sobre la clase, vence en su propia transacción las ofertas que ya pasaron de su hora.
 * Va aparte para que quede guardado aunque la operación que sigue no se pueda hacer (clase llena, por ejemplo).
 * Solo abre la transacción si hay algo que vencer.
 */
export async function settleDueOffers(db: Db, classId: string, now: Date): Promise<void> {
  if (!isUuid(classId)) return;
  const [any] = await db
    .select({ id: waitlistEntry.id })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.status, 'ofrecida'), lte(waitlistEntry.offerExpiresAt, now)))
    .limit(1);
  if (!any) return;
  await inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    await expireDueOffers(tx, await lockClass(tx, classId), rules, now);
  });
}

/** El reformer que se le apartó a la alumna en esa clase y que sigue en pie a `now`, o null si no tiene. */
export async function heldReformer(db: DbOrTx, studentId: string, classId: string, now: Date): Promise<{ id: string; number: number } | null> {
  const [row] = await db
    .select({ id: reformer.id, number: reformer.number })
    .from(waitlistEntry)
    .innerJoin(reformer, eq(reformer.id, waitlistEntry.reformerId))
    .where(
      and(
        eq(waitlistEntry.classId, classId),
        eq(waitlistEntry.studentId, studentId),
        eq(waitlistEntry.status, 'ofrecida'),
        gt(waitlistEntry.offerExpiresAt, now),
        eq(reformer.inUse, true),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * El reformer para su reserva cuando llega a la clase por su cuenta (reservar o cambiarse a ella).
 * Si ya se le apartó uno y no pide otro (o pide ese), es el suyo: para ella no cuenta como ocupado.
 * Si no, el que pidió o el sugerido (`chooseReformer`). Con la clase ya bloqueada y sus ofertas vencidas ya vencidas.
 */
export async function reformerForStudent(tx: Tx, classId: string, studentId: string, wantedId: string | undefined, now: Date): Promise<{ id: string; number: number }> {
  const held = await heldReformer(tx, studentId, classId, now);
  if (held && (!wantedId || wantedId === held.id)) return held;
  return chooseReformer(tx, classId, studentId, wantedId);
}

/**
 * La alumna ya tiene lugar en la clase (`book`, `moveBooking`, `acceptOffer`, con la reserva ya escrita en la misma
 * transacción): se borran sus «Se acabó el tiempo» de las filas de esa clase, por sus ids, sin mirar cuándo ni quién
 * venció la oferta (`book`, el reloj o `loadEspera` al abrir la lista). Si no, en la campana quedaría junto a «Reserva
 * confirmada» (caso de Fable del 2e-avisos, decidido en la revisión). Los de otras clases no se tocan.
 */
export async function forgetTimeUp(tx: Tx, studentId: string, classId: string): Promise<void> {
  const entries = await tx
    .select({ id: waitlistEntry.id })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.studentId, studentId)));
  if (entries.length === 0) return;
  await tx.delete(studentNotification).where(
    and(
      eq(studentNotification.studentId, studentId),
      inArray(
        studentNotification.dedupeKey,
        entries.map((e) => tiempoKey(e.id)),
      ),
    ),
  );
}

/**
 * La alumna ya tiene lugar en la clase por otro camino (`book`, `moveBooking`): sale de su fila y se borran sus
 * «Se acabó el tiempo» de esa clase (`forgetTimeUp`).
 * Devuelve el reformer que tenía apartado (o null): si no es el que reservó, ese lugar queda libre para la fila.
 */
export async function closeOwnEntries(tx: Tx, studentId: string, classId: string, now: Date): Promise<string | null> {
  await forgetTimeUp(tx, studentId, classId);
  const mine = await tx
    .select({ id: waitlistEntry.id, status: waitlistEntry.status, reformerId: waitlistEntry.reformerId })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.studentId, studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
  if (mine.length === 0) return null;
  await tx
    .update(waitlistEntry)
    .set({ status: 'aceptada', updatedAt: now })
    .where(
      inArray(
        waitlistEntry.id,
        mine.map((e) => e.id),
      ),
    );
  return mine.find((e) => e.status === 'ofrecida')?.reformerId ?? null;
}
