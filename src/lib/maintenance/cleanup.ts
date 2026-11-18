import { and, inArray, isNotNull, lt, notInArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { gallerySlot, notification, photo, profileChangeRequest, publication, teamMember } from '@/db/schema';
import type { PhotoStorage } from '@/lib/photos/storage';

const DAY = 24 * 60 * 60_000;
export const PHOTO_GRACE_MS = DAY;
export const NOTIFICATION_KEEP_DAYS = 180;

type SnapshotPhotos = { equipo?: { photo?: { id?: unknown } | null }[]; galeria?: { photo?: { id?: unknown } | null }[] };

/** Ids de foto dentro de una copia publicada (equipo[].photo.id y galeria[].photo.id). */
export function photoIdsIn(snapshot: unknown): string[] {
  const s = (snapshot ?? {}) as SnapshotPhotos;
  const list = [...(Array.isArray(s.equipo) ? s.equipo : []), ...(Array.isArray(s.galeria) ? s.galeria : [])];
  return list.map((x) => x?.photo?.id).filter((v): v is string => typeof v === 'string');
}

/** Fotos que algo usa: fichas, galería, solicitudes (abiertas e historial) y cualquier copia publicada. */
async function usedPhotoIds(db: DbOrTx): Promise<Set<string>> {
  const used = new Set<string>();
  for (const r of await db.select({ id: teamMember.photoId }).from(teamMember).where(isNotNull(teamMember.photoId))) used.add(r.id!);
  for (const r of await db.select({ id: gallerySlot.photoId }).from(gallerySlot).where(isNotNull(gallerySlot.photoId))) used.add(r.id!);
  for (const r of await db.select({ id: profileChangeRequest.photoId }).from(profileChangeRequest).where(isNotNull(profileChangeRequest.photoId))) used.add(r.id!);
  // Las copias se leen aquí y no en SQL: cuenta cualquier copia, sin importar su estado.
  for (const r of await db.select({ snapshot: publication.snapshot }).from(publication)) for (const id of photoIdsIn(r.snapshot)) used.add(id);
  return used;
}

/** Borra las fotos que nada usa y tienen más de 24 horas: primero sus archivos, luego la fila. Devuelve cuántas. */
export async function cleanupPhotos(db: DbOrTx, storage: Pick<PhotoStorage, 'delete'>, now = new Date()): Promise<number> {
  const used = [...(await usedPhotoIds(db))];
  const old = await db
    .select()
    .from(photo)
    .where(and(lt(photo.createdAt, new Date(now.getTime() - PHOTO_GRACE_MS)), used.length ? notInArray(photo.id, used) : undefined));
  let n = 0;
  for (const p of old) {
    try {
      await storage.delete(p.largeKey);
      await storage.delete(p.smallKey);
    } catch (err) {
      // La fila se queda para el siguiente intento: así nunca queda un archivo sin su fila.
      console.error(`[limpieza] no se pudo borrar el archivo de la foto ${p.id}`, err);
      continue;
    }
    await db.delete(photo).where(inArray(photo.id, [p.id]));
    n++;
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
