import { and, count, desc, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { studentNotification } from '@/db/schema';
import { isUuid } from '@/lib/validation';

export type InboxItem = { id: string; kind: string; title: string; body: string; href: string; read: boolean; createdAt: Date };

/** Los avisos de la alumna, lo más nuevo primero (la campana y Tus avisos). */
export async function listInbox(db: DbOrTx, studentId: string, limit = 50): Promise<InboxItem[]> {
  const rows = await db
    .select()
    .from(studentNotification)
    .where(eq(studentNotification.studentId, studentId))
    .orderBy(desc(studentNotification.createdAt), desc(studentNotification.id))
    .limit(limit);
  return rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, href: r.href, read: r.readAt !== null, createdAt: r.createdAt }));
}

/** Cuántos no ha visto: el número de la campana y del ícono de la app. */
export async function unreadCount(db: DbOrTx, studentId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt)));
  return row.n;
}

/** Marca uno como visto. Uno ajeno o un id raro no hace nada: para ella no existe. */
export async function markRead(db: DbOrTx, studentId: string, id: string, now: Date): Promise<void> {
  if (!isUuid(id)) return;
  await db
    .update(studentNotification)
    .set({ readAt: now })
    .where(and(eq(studentNotification.id, id), eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt)));
}

/** Marca todos como vistos (al abrir Tus avisos). Devuelve cuántos cambió. */
export async function markAllRead(db: DbOrTx, studentId: string, now: Date): Promise<number> {
  const rows = await db
    .update(studentNotification)
    .set({ readAt: now })
    .where(and(eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt)))
    .returning({ id: studentNotification.id });
  return rows.length;
}
