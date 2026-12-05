import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { booking, classSession, student, studentNotification, teamMember } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { parseInput } from '@/lib/validation';
import type { ClaseDeMeta } from './camino';

/**
 * Lo que pinta la meta lograda. `clase`: la n-ésima tomada (H12), o null si el pase de lista ya no deja tantas. `metas`:
 * las del ajuste del estudio (`rules.metas`), para que el sello gire como el suyo en Tu camino.
 */
export type Celebracion = { n: number; siguiente: number | null; /** El día de su primera clase tomada. */ desde: string | null; nombre: string; clase: ClaseDeMeta | null; metas: number[] };

/**
 * La meta más alta que el reloj ya le dejó en la bandeja. La clave es la de `notices.meta` ("meta:25"),
 * igual que el reloj busca "recordatorio:<reserva>" (src/lib/booking/clock.ts). Solo las claves que son
 * «meta:» y un número: esto corre en cada pantalla (tarea 15) y una clave rara no debe tumbarla.
 */
async function topNotified(db: DbOrTx, studentId: string): Promise<number> {
  const [row] = await db
    .select({ top: sql<number>`coalesce(max(split_part(${studentNotification.dedupeKey}, ':', 2)::int), 0)::int` })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, 'meta'), sql`${studentNotification.dedupeKey} ~ '^meta:[0-9]+$'`));
  return row.top;
}

/** La meta que falta celebrarle (la más alta), o null (lectura 11). */
export async function pendingGoal(db: DbOrTx, studentId: string): Promise<Celebracion | null> {
  const top = await topNotified(db, studentId);
  const [s] = await db.select({ celebrated: student.celebratedGoal, name: student.name }).from(student).where(eq(student.id, studentId));
  if (!s || top <= s.celebrated) return null;
  const rules = await getBookingRules(db);
  // Una función: los `select` de drizzle cambian al llamar `limit` y `offset`, así que cada consulta arma el suyo.
  const tomadas = () =>
    db
      .select({ date: classSession.localDate, coachId: classSession.coachId, coachName: teamMember.name })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
      .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')))
      // El mismo orden que `loadTomadas`, al revés: la n-ésima es la misma en Tu camino y aquí.
      .orderBy(asc(classSession.startsAt), asc(booking.id));
  const [first] = await tomadas().limit(1);
  const [nth] = await tomadas().limit(1).offset(top - 1);
  return { n: top, siguiente: rules.metas.find((m) => m > top) ?? null, desde: first?.date ?? null, nombre: s.name, clase: nth ?? null, metas: rules.metas };
}

const seenSchema = z.object({ n: z.number({ error: 'No encontramos esa meta.' }).int().min(1, 'No encontramos esa meta.') });

/** «Seguir»: ya vio esa meta. Nunca pasa de la más alta lograda ni baja la que ya tenía. */
export async function markGoalSeen(db: DbOrTx, studentId: string, raw: unknown): Promise<void> {
  const { n } = parseInput(seenSchema, raw);
  const upTo = Math.min(n, await topNotified(db, studentId));
  await db
    .update(student)
    .set({ celebratedGoal: sql`greatest(${student.celebratedGoal}, ${upTo}::int)` })
    .where(eq(student.id, studentId));
}
