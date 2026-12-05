import { and, count, desc, eq, inArray, isNull, lt, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { studentNotification } from '@/db/schema';
import { isUuid } from '@/lib/validation';
import { deliverableUntil } from './vigencia';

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

export type BandejaItem = InboxItem & { ofertaHasta: Date | null };
export type BandejaVista = { items: BandejaItem[]; nuevos: number };

const BANDEJA_MAX = 50;

/**
 * Lo que enseña la bandeja (la campana, Tus avisos y la página de computadora), sin cambiar nada: los 50 más nuevos, con
 * `read` como está (así salen «Nuevos»). «Se liberó tu lugar» trae hasta cuándo sirve la oferta mientras siga en pie,
 * aunque ya se haya visto (la spec no pide que sea nuevo; `deliverableUntil` ya corta a las 24 h).
 */
export async function abrirBandeja(db: DbOrTx, studentId: string, now: Date): Promise<BandejaVista> {
  const rows = await db
    .select()
    .from(studentNotification)
    .where(eq(studentNotification.studentId, studentId))
    .orderBy(desc(studentNotification.createdAt), desc(studentNotification.id))
    .limit(BANDEJA_MAX);
  const items = await Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      body: r.body,
      href: r.href,
      read: r.readAt !== null,
      createdAt: r.createdAt,
      ofertaHasta: r.kind === 'lugar_liberado' ? await deliverableUntil(db, r, now) : null,
    })),
  );
  return { items, nuevos: items.filter((i) => !i.read).length };
}

/**
 * La alumna ya vio `vista`: quedan vistos **sus** nuevos, no «todos» (un aviso que el ciclo de envío escribe entre la
 * lectura y esto sigue nuevo). Si la lista venía llena, también los de más abajo, que no caben y nunca se enseñarían.
 */
export async function marcarVistos(db: DbOrTx, studentId: string, vista: BandejaVista, now: Date): Promise<void> {
  const ids = vista.items.filter((i) => !i.read).map((i) => i.id);
  const corte = vista.items.length === BANDEJA_MAX ? vista.items[vista.items.length - 1].createdAt : null;
  if (!ids.length && !corte) return;
  const cuales = corte
    ? ids.length
      ? or(inArray(studentNotification.id, ids), lt(studentNotification.createdAt, corte))
      : lt(studentNotification.createdAt, corte)
    : inArray(studentNotification.id, ids);
  await db
    .update(studentNotification)
    .set({ readAt: now })
    .where(and(eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt), cuales));
}
