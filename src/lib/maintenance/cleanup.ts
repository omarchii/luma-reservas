import { and, eq, isNotNull, lt, notInArray, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { gallerySlot, notification, photo, profileChangeRequest, publication, teamMember, user } from '@/db/schema';
import type { PhotoStorage } from '@/lib/photos/storage';

const DAY = 24 * 60 * 60_000;
export const PHOTO_GRACE_MS = DAY;
export const NOTIFICATION_KEEP_DAYS = 180;

/** before->>'photoId' de una solicitud: la foto que tenía la ficha antes de aprobarla. */
const beforePhotoId = sql<string | null>`${profileChangeRequest.before}->>'photoId'`;

/**
 * Una aprobación que todavía se puede deshacer: la ficha sigue en la versión que dejó la aprobación
 * y ninguna publicación buena que lleve a esa persona empezó después (una ficha oculta no sale en la copia, y ahí deshacer sigue siendo posible). Solo entonces se guarda la foto de antes.
 */
const undoStillPossible = and(
  eq(profileChangeRequest.status, 'aprobada'),
  isNotNull(beforePhotoId),
  sql`exists (select 1 from ${teamMember} where ${teamMember.id} = ${profileChangeRequest.teamMemberId} and ${teamMember.version} = (${profileChangeRequest.before}->>'version')::int)`,
  sql`not exists (select 1 from ${publication} where ${publication.status} = 'lista' and ${publication.startedAt} > ${profileChangeRequest.reviewedAt} and ${publication.snapshot}->'equipo' @> jsonb_build_array(jsonb_build_object('id', ${profileChangeRequest.teamMemberId}::text)))`,
);

type SnapshotPhotos = { equipo?: { photo?: { id?: unknown } | null }[]; galeria?: { photo?: { id?: unknown } | null }[] };

/** Ids de foto dentro de una copia publicada (equipo[].photo.id y galeria[].photo.id). */
export function photoIdsIn(snapshot: unknown): string[] {
  const s = (snapshot ?? {}) as SnapshotPhotos;
  const list = [...(Array.isArray(s.equipo) ? s.equipo : []), ...(Array.isArray(s.galeria) ? s.galeria : [])];
  return list.map((x) => x?.photo?.id).filter((v): v is string => typeof v === 'string');
}

/** Fotos que algo usa: fotos de cuenta (Mi cuenta), fichas, galería, solicitudes (abiertas e historial) y cualquier copia publicada. */
async function usedPhotoIds(db: DbOrTx): Promise<Set<string>> {
  const used = new Set<string>();
  for (const r of await db.select({ id: user.photoId }).from(user).where(isNotNull(user.photoId))) used.add(r.id!);
  for (const r of await db.select({ id: teamMember.photoId }).from(teamMember).where(isNotNull(teamMember.photoId))) used.add(r.id!);
  for (const r of await db.select({ id: gallerySlot.photoId }).from(gallerySlot).where(isNotNull(gallerySlot.photoId))) used.add(r.id!);
  for (const r of await db.select({ id: profileChangeRequest.photoId }).from(profileChangeRequest).where(isNotNull(profileChangeRequest.photoId))) used.add(r.id!);
  // La foto que tenía la ficha antes de aprobar: se guarda mientras "Deshacer la aprobación" siga siendo posible.
  for (const r of await db.select({ id: beforePhotoId }).from(profileChangeRequest).where(undoStillPossible)) used.add(r.id!);
  // Las copias se leen aquí y no en SQL: cuenta cualquier copia, sin importar su estado.
  for (const r of await db.select({ snapshot: publication.snapshot }).from(publication)) for (const id of photoIdsIn(r.snapshot)) used.add(id);
  return used;
}

/** ¿Algo usa esta foto ahora? Mismas fuentes que usedPhotoIds, para una sola foto. */
async function isPhotoUsed(db: DbOrTx, id: string): Promise<boolean> {
  if ((await db.select({ id: user.id }).from(user).where(eq(user.photoId, id)).limit(1)).length) return true;
  if ((await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.photoId, id)).limit(1)).length) return true;
  if ((await db.select({ slot: gallerySlot.slot }).from(gallerySlot).where(eq(gallerySlot.photoId, id)).limit(1)).length) return true;
  if ((await db.select({ id: profileChangeRequest.id }).from(profileChangeRequest).where(eq(profileChangeRequest.photoId, id)).limit(1)).length) return true;
  if ((await db.select({ id: profileChangeRequest.id }).from(profileChangeRequest).where(and(undoStillPossible, eq(beforePhotoId, id))).limit(1)).length) return true;
  for (const r of await db.select({ snapshot: publication.snapshot }).from(publication)) if (photoIdsIn(r.snapshot).includes(id)) return true;
  return false;
}

/** Ids de las fotos que hoy parecen sueltas y tienen más de 24 horas. Cada una se vuelve a revisar al borrarla. */
export async function unusedPhotoCandidates(db: DbOrTx, now = new Date()): Promise<string[]> {
  const used = [...(await usedPhotoIds(db))];
  const rows = await db
    .select({ id: photo.id })
    .from(photo)
    .where(and(lt(photo.createdAt, new Date(now.getTime() - PHOTO_GRACE_MS)), used.length ? notInArray(photo.id, used) : undefined));
  return rows.map((r) => r.id);
}

/**
 * Borra una foto si, con su fila bloqueada, nada la usa. El bloqueo detiene a quien quiera conectarla
 * (la llave foránea espera a que termine) y la nueva revisión ve a quien la conectó entre medio.
 * Si borrar un archivo falla, la transacción se deshace y la fila se queda para el siguiente intento.
 * La original se borra solo si ninguna otra foto la comparte.
 */
export async function deletePhotoIfUnused(db: DbOrTx, storage: Pick<PhotoStorage, 'delete'>, id: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(photo).where(eq(photo.id, id)).for('update');
    if (!row || (await isPhotoUsed(tx, id))) return false;
    await tx.delete(photo).where(eq(photo.id, id));
    await storage.delete(row.largeKey);
    await storage.delete(row.smallKey);
    if (row.mobile) await storage.delete(row.mobile.key);
    // Las fotos acomodadas comparten la original: solo se borra cuando ya ninguna la usa.
    // Quien acomoda bloquea la foto de origen al conectar la nueva, así que esta revisión la ve.
    if (row.originalKey) {
      const others = await tx.select({ id: photo.id }).from(photo).where(eq(photo.originalKey, row.originalKey)).limit(1);
      if (others.length === 0) await storage.delete(row.originalKey);
    }
    return true;
  });
}

/** Borra las fotos que nada usa y tienen más de 24 horas, con sus archivos. Devuelve cuántas. */
export async function cleanupPhotos(db: DbOrTx, storage: Pick<PhotoStorage, 'delete'>, now = new Date()): Promise<number> {
  let n = 0;
  for (const id of await unusedPhotoCandidates(db, now)) {
    try {
      if (await deletePhotoIfUnused(db, storage, id)) n++;
    } catch (err) {
      console.error(`[limpieza] no se pudo borrar la foto ${id}`, err);
    }
  }
  return n;
}

/** Borra los avisos de más de 180 días, leídos o no. Devuelve cuántos. */
export async function cleanupNotifications(db: DbOrTx, now = new Date()): Promise<number> {
  const rows = await db
    .delete(notification)
    .where(lt(notification.createdAt, new Date(now.getTime() - NOTIFICATION_KEEP_DAYS * DAY)))
    .returning({ id: notification.id });
  return rows.length;
}
