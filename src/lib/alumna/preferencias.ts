import { and, eq, isNull, lt, max, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { student, studentPackage } from '@/db/schema';
import { parseInput } from '@/lib/validation';

export type ScheduleView = 'dia' | 'semana';
const scheduleViewSchema = z.enum(['dia', 'semana'], { error: 'Elige día o semana.' });

/** Lo que la app recuerda de ella: Día o Semana, y cuándo le salió por última vez el aviso de «sin clases». */
export async function readPreferences(db: DbOrTx, studentId: string): Promise<{ scheduleView: ScheduleView | null; noClassesNoticeAt: Date | null }> {
  const [row] = await db.select({ scheduleView: student.scheduleView, noClassesNoticeAt: student.noClassesNoticeAt }).from(student).where(eq(student.id, studentId));
  return { scheduleView: row?.scheduleView ?? null, noClassesNoticeAt: row?.noClassesNoticeAt ?? null };
}

export async function saveScheduleView(db: DbOrTx, studentId: string, raw: unknown): Promise<void> {
  const view = parseInput(scheduleViewSchema, raw);
  await db.update(student).set({ scheduleView: view, updatedAt: new Date() }).where(eq(student.id, studentId));
}

/*
 * El aviso de «sin clases» sale una vez cada vez que se le acaban (lectura 9, decidido por el usuario el 2026-12-01):
 * le toca si nunca le ha salido, o si le salió antes de su último paquete (lo recibió después y también se le acabó).
 * Sin columna nueva: se compara `student.no_classes_notice_at` con el `created_at` más nuevo de sus paquetes.
 */

/**
 * La hora en que recibió su último paquete que no está anulado (3a: uno anulado no vuelve a sacar el aviso), como
 * expresión de SQL (para comparar dentro de la misma consulta).
 */
const lastPackageAt = (studentId: string) =>
  sql<Date | null>`(select ${max(studentPackage.createdAt)} from ${studentPackage} where ${studentPackage.studentId} = ${studentId} and ${studentPackage.voidedAt} is null)`;

/** Le toca el aviso en esta vuelta: nunca le ha salido, o le salió antes de recibir su último paquete. */
const noticeDue = (studentId: string) => and(eq(student.id, studentId), or(isNull(student.noClassesNoticeAt), lt(student.noClassesNoticeAt, lastPackageAt(studentId))));

/** ¿Le toca el aviso de «sin clases»? Solo dice si ya le salió en esta vuelta; si tiene clases lo decide `creditFor`. */
export async function noClassesNoticeDue(db: DbOrTx, studentId: string): Promise<boolean> {
  const [row] = await db.select({ id: student.id }).from(student).where(noticeDue(studentId));
  return !!row;
}

/** Anota que ya le salió el aviso en esta vuelta. Devuelve true si lo anotó (si dos pestañas lo piden a la vez, solo una). */
export async function markNoClassesNotice(db: DbOrTx, studentId: string, now: Date): Promise<boolean> {
  const rows = await db.update(student).set({ noClassesNoticeAt: now }).where(noticeDue(studentId)).returning({ id: student.id });
  return rows.length > 0;
}
