import { and, eq, inArray } from 'drizzle-orm';
import type { Tx } from '@/db';
import { waitlistEntry } from '@/db/schema';
import { availablePackage, classLabel, freeReformers, notifyStudent, type ClassRow } from './core';
import { canOffer } from './decide';
import { notices } from './notices';
import type { BookingRules } from './rules';

export type EntryRow = typeof waitlistEntry.$inferSelect;

/**
 * Regla 7: aparta cada lugar libre para la primera de la fila que tenga clase disponible para ese día.
 * A las que no tienen se las salta y siguen esperando. Dentro de la última hora no ofrece nada.
 * Con la clase ya bloqueada. Devuelve cuántas ofertas hizo.
 */
export async function offerFreePlaces(tx: Tx, cls: ClassRow, rules: BookingRules, now: Date): Promise<number> {
  if (cls.status !== 'programada' || !canOffer(cls.startsAt, now, rules)) return 0;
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
      if (await availablePackage(tx, w.studentId, cls.localDate, rules)) {
        next = w;
        break;
      }
    }
    if (!next) return made;
    await tx
      .update(waitlistEntry)
      .set({ status: 'ofrecida', reformerId: free[0].id, offeredAt: now, offerExpiresAt: new Date(now.getTime() + rules.esperaMinutosOferta * 60_000), updatedAt: now })
      .where(eq(waitlistEntry.id, next.id));
    await notifyStudent(tx, next.studentId, notices.lugarLiberado(next.id, cls.id, await classLabel(tx, cls)));
    made++;
  }
}

/** Se le acabó el tiempo a una oferta: se le avisa y el lugar pasa a la siguiente. Con la clase ya bloqueada. */
export async function expireOffer(tx: Tx, entry: Pick<EntryRow, 'id' | 'studentId'>, cls: ClassRow, rules: BookingRules, now: Date) {
  await tx.update(waitlistEntry).set({ status: 'vencida', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
  await notifyStudent(tx, entry.studentId, notices.tiempoAcabado(entry.id, cls.id, await classLabel(tx, cls)));
  await offerFreePlaces(tx, cls, rules, now);
}

/**
 * La alumna ya tiene lugar en la clase por otro camino: sale de su fila.
 * Devuelve true si tenía un reformer apartado, que entonces hay que ofrecer a la siguiente.
 */
export async function closeOwnEntries(tx: Tx, studentId: string, classId: string, now: Date): Promise<boolean> {
  const mine = await tx
    .select({ id: waitlistEntry.id, status: waitlistEntry.status })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.studentId, studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
  if (mine.length === 0) return false;
  await tx
    .update(waitlistEntry)
    .set({ status: 'aceptada', updatedAt: now })
    .where(
      inArray(
        waitlistEntry.id,
        mine.map((e) => e.id),
      ),
    );
  return mine.some((e) => e.status === 'ofrecida');
}
