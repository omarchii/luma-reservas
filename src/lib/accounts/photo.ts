import { eq, getTableName, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { photo, teamMember, user } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { deletePhotoIfUnused } from '@/lib/maintenance/cleanup';
import type { Actor } from '@/lib/permissions/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { parseInput } from '@/lib/validation';

/**
 * El id de la cuenta dentro de la subconsulta: un valor, o la columna de la consulta de afuera escrita con su
 * tabla (Drizzle quita el nombre de la tabla cuando la consulta tiene una sola, y adentro se confundiría).
 */
function outerRef(userId: AnyPgColumn | string): SQL {
  if (typeof userId === 'string') return sql`${userId}`;
  return sql`${sql.identifier(getTableName(userId.table))}.${sql.identifier(userId.name)}`;
}

/**
 * La foto que se ve de una persona en el panel: la de su cuenta (Mi cuenta) y, si no tiene, la de su ficha
 * del equipo ligada. null = ninguna (se ve su inicial). `userId`: el id de la cuenta, o la columna que lo trae.
 * Es la única regla: menú, Usuarios, avisos y "te pidió un ajuste" la usan.
 * Las tablas van con alias propios (pu, pt, pp): así el "user" de la consulta de afuera no se confunde con el de adentro.
 */
export function personPhotoId(userId: AnyPgColumn | string) {
  const id = outerRef(userId);
  return sql<string | null>`coalesce((select pu.photo_id from "user" pu where pu.id = ${id}), (select pt.photo_id from "team_member" pt where pt.user_id = ${id}))`;
}

/** La llave de la versión chica de esa foto (personPhotoId). */
export function personPhotoKey(userId: AnyPgColumn | string) {
  return sql<string | null>`(select pp.small_key from "photo" pp where pp.id = ${personPhotoId(userId)})`;
}

const PHOTO_GONE = 'Esa foto ya no está. Súbela de nuevo.';
const photoInput = z.object({ photoId: z.guid({ error: PHOTO_GONE }).transform((v) => v.toLowerCase()) });

/** Mi cuenta › Tu foto: la de la cuenta (si tiene) y la de su ficha del equipo (si tiene), ya como direcciones. */
export async function getMyPhotos(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, userId: string): Promise<{ own: string | null; team: string | null }> {
  const [own] = await db.select({ key: photo.smallKey }).from(user).innerJoin(photo, eq(photo.id, user.photoId)).where(eq(user.id, userId));
  const [team] = await db.select({ key: photo.smallKey }).from(teamMember).innerJoin(photo, eq(photo.id, teamMember.photoId)).where(eq(teamMember.userId, userId));
  return { own: own ? storage.url(own.key) : null, team: team ? storage.url(team.key) : null };
}

/** La foto de antes ya no la usa nadie: se borra del almacén y de la tabla. Si falla, la limpieza la recoge después. */
async function dropOld(db: Db, storage: PhotoStorage, id: string | null) {
  if (!id) return;
  try {
    await deletePhotoIfUnused(db, storage, id);
  } catch (err) {
    console.error(`[mi cuenta] no se pudo borrar la foto ${id}; la limpieza lo intentará de nuevo`, err);
  }
}

/**
 * Mi cuenta › Subir o Cambiar foto: pone en la cuenta propia una foto de cuenta que subió ella misma
 * (por /api/fotos, uso `cuenta`). La de antes se borra.
 */
export async function setMyPhoto(db: Db, actor: Actor, storage: PhotoStorage, raw: unknown): Promise<{ url: string }> {
  const { photoId } = parseInput(photoInput, raw);
  const { old, key } = await db.transaction(async (tx) => {
    const [p] = await tx.select({ smallKey: photo.smallKey, purpose: photo.purpose, createdBy: photo.createdBy }).from(photo).where(eq(photo.id, photoId));
    // Solo una foto de cuenta que subió ella: así nadie pone en su cuenta la foto de otra persona.
    if (!p || p.purpose !== 'cuenta' || p.createdBy !== actor.id) throw new UserFacingError(PHOTO_GONE);
    const [current] = await tx.select({ photoId: user.photoId }).from(user).where(eq(user.id, actor.id)).for('update');
    const before = current?.photoId ?? null;
    if (before === photoId) return { old: null, key: p.smallKey };
    await tx.update(user).set({ photoId, updatedAt: new Date() }).where(eq(user.id, actor.id));
    await logAudit(tx, { actorId: actor.id, action: 'cuenta.foto', entity: 'user', entityId: actor.id, summary: 'Cambió su foto' });
    return { old: before, key: p.smallKey };
  });
  await dropOld(db, storage, old);
  return { url: storage.url(key) };
}

/** Mi cuenta › Quitar foto: deja la cuenta propia sin foto de cuenta (se vuelve a ver la de su ficha, o su inicial). */
export async function removeMyPhoto(db: Db, actor: Actor, storage: PhotoStorage): Promise<void> {
  const old = await db.transaction(async (tx) => {
    const [current] = await tx.select({ photoId: user.photoId }).from(user).where(eq(user.id, actor.id)).for('update');
    if (!current?.photoId) return null;
    await tx.update(user).set({ photoId: null, updatedAt: new Date() }).where(eq(user.id, actor.id));
    await logAudit(tx, { actorId: actor.id, action: 'cuenta.foto', entity: 'user', entityId: actor.id, summary: 'Quitó su foto' });
    return current.photoId;
  });
  await dropOld(db, storage, old);
}
