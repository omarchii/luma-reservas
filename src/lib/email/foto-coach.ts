import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { photo, teamMember } from '@/db/schema';
import { jpgCuadradoArriba } from '@/lib/photos/process';
import type { PhotoStorage } from '@/lib/photos/storage';
import { memoConTope } from '@/lib/memo-con-tope';

/** 160 px: el círculo de 64 del correo, nítido en pantallas de 2× y 2,5×. */
export const LADO_FOTO_COACH = 160;

/** Cuántas fotos guarda la memoria: de sobra para el equipo del estudio. */
const TOPE_FOTOS = 50;

/**
 * La foto de la ficha de alguien del equipo, para los correos: JPG de 160 × 160 sacado de la foto chica. Solo fotos que
 * usa una ficha del equipo (la de la cuenta de una alumna no sale por aquí). null si no hay tal foto o ya no está guardada.
 */
async function armar(photoId: string, db: DbOrTx, storage: PhotoStorage): Promise<Buffer | null> {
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

/**
 * `armar`, guardado en memoria por id: la dirección es pública y va en cada recordatorio, y sin esto cada pedido haría una
 * consulta, una lectura del almacén y pasaría por la única fila de sharp (la de las fotos que sube el panel). Vale porque
 * una foto nueva es otro id. Los pedidos a la vez del mismo id esperan el mismo trabajo. No se guardan los fallos ni el
 * null: un id que más tarde se liga a una ficha sale en cuanto se liga, y un id sin ficha solo cuesta una consulta.
 */
const guardadas = memoConTope(TOPE_FOTOS, armar, (jpg) => jpg !== null);

export function fotoCoachParaCorreo(db: DbOrTx, storage: PhotoStorage, photoId: string): Promise<Buffer | null> {
  return guardadas(photoId, db, storage);
}

/** Para las pruebas: cada una empieza con la memoria vacía. */
export const vaciarFotosCoach = () => guardadas.vaciar();
