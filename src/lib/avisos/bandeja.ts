import { and, count, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { studentNotification } from '@/db/schema';
import { isUuid } from '@/lib/validation';
import { MAX_AGE_MS, deliverableUntil } from './vigencia';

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
 * Los avisos de más abajo que la última fila enseñada (`ultimo`), por `(created_at, id)`, el mismo orden de
 * `abrirBandeja`. Se compara en la base: así entran los que empatan en la fecha y no se pierden los microsegundos que
 * `Date` no guarda.
 */
const debajoDe = (ultimo: string) =>
  sql`(${studentNotification.createdAt}, ${studentNotification.id}) < (select c.created_at, c.id from ${studentNotification} c where c.id = ${ultimo})`;

/**
 * Lo que enseña la bandeja (la campana, Tus avisos y la página de computadora), sin cambiar nada: los 50 más nuevos, con
 * `read` como está (así salen «Nuevos»). «Se liberó tu lugar» trae hasta cuándo sirve la oferta mientras siga en pie,
 * aunque ya se haya visto (la spec no pide que sea nuevo). Para este aviso `deliverableUntil` da el `offerExpiresAt` de
 * la oferta, sin tope de 24 h; pero la oferta dura a lo más `esperaMinutosOferta` (240 min), así que uno de más de
 * 24 h ya no puede estar en pie: va con null sin consultar.
 *
 * `nuevos` es el mismo número que la campana (`unreadCount`): con la lista llena suma los sin ver de más abajo, que no
 * caben. Son justo los que `marcarVistos` deja vistos, así que el título no brinca de «60 nuevos» a «50 nuevos» (casos
 * de Fable del 2e-avisos). Uno que llega después de leer la lista no entra: es más nuevo que la primera fila.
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
      ofertaHasta: r.kind === 'lugar_liberado' && now.getTime() - r.createdAt.getTime() < MAX_AGE_MS ? await deliverableUntil(db, r, now) : null,
    })),
  );
  const enLista = items.filter((i) => !i.read).length;
  if (items.length < BANDEJA_MAX) return { items, nuevos: enLista };
  const [abajo] = await db
    .select({ n: count() })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt), debajoDe(items[items.length - 1].id)));
  return { items, nuevos: enLista + abajo.n };
}

/**
 * La alumna ya vio `vista`: quedan vistos **sus** nuevos, no «todos» (un aviso que el ciclo de envío escribe entre la
 * lectura y esto sigue nuevo). Si la lista venía llena, también los de más abajo (`debajoDe`), que no caben y nunca se
 * enseñarían.
 */
export async function marcarVistos(db: DbOrTx, studentId: string, vista: BandejaVista, now: Date): Promise<void> {
  const ids = vista.items.filter((i) => !i.read).map((i) => i.id);
  const ultimo = vista.items.length === BANDEJA_MAX ? vista.items[vista.items.length - 1].id : null;
  if (!ids.length && !ultimo) return;
  const debajo = ultimo ? debajoDe(ultimo) : undefined;
  const cuales = debajo ? (ids.length ? or(inArray(studentNotification.id, ids), debajo) : debajo) : inArray(studentNotification.id, ids);
  await db
    .update(studentNotification)
    .set({ readAt: now })
    .where(and(eq(studentNotification.studentId, studentId), isNull(studentNotification.readAt), cuales));
}
