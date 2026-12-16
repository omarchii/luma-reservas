import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { photo, teamMember } from '@/db/schema';
import { jpgCuadradoArriba } from '@/lib/photos/process';
import type { PhotoStorage } from '@/lib/photos/storage';

/** 160 px: el círculo de 64 del correo, nítido en pantallas de 2× y 2,5×. */
export const LADO_FOTO_COACH = 160;

/**
 * La foto de la ficha de alguien del equipo, para los correos: JPG de 160 × 160 sacado de la foto chica. Solo fotos que
 * usa una ficha del equipo (la de la cuenta de una alumna no sale por aquí). null si no hay tal foto o ya no está guardada.
 */
export async function fotoCoachParaCorreo(db: DbOrTx, storage: PhotoStorage, photoId: string): Promise<Buffer | null> {
  const [row] = await db
    .select({ smallKey: photo.smallKey })
    .from(photo)
    .innerJoin(teamMember, eq(teamMember.photoId, photo.id))
    .where(eq(photo.id, photoId))
    .limit(1);
  if (!row) return null;
  const chica = await storage.get(row.smallKey);
  return chica ? jpgCuadradoArriba(chica, LADO_FOTO_COACH) : null;
}
