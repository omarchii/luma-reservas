import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { booking, classSession, student, studentNotification } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { parseInput } from '@/lib/validation';

/** Lo que pinta la meta lograda (`meta9`). */
export type Celebracion = { n: number; siguiente: number | null; /** El día de su primera clase tomada. */ desde: string | null; nombre: string };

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
  const [first] = await db
    .select({ date: classSession.localDate })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')))
    .orderBy(asc(classSession.startsAt))
    .limit(1);
  return { n: top, siguiente: rules.metas.find((m) => m > top) ?? null, desde: first?.date ?? null, nombre: s.name };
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
