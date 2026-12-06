import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, type Equipo } from './acceso';

export const NOTA_MAX = 140;

/**
 * Guarda la nota de la clase (solo equipo; decisión 8): una por clase, quien guarda al último la reemplaza. Se recorta
 * antes de validar; vacía (o solo espacios, que la CHECK de la base dejaría pasar) la borra, con su autora y su hora.
 * La ven quienes ven la clase y nunca llega a la alumna. El texto no va a la bitácora ni al registro del servidor.
 */
export async function guardarNota(db: Db, e: Equipo, input: { classId: string; text: string }, now: Date): Promise<{ note: string | null }> {
  const note = input.text.trim() || null;
  if (note && note.length > NOTA_MAX) throw new UserFacingError(`Es muy larga. Usa hasta ${NOTA_MAX} letras.`, 'text');
  const [c] = isUuid(input.classId) ? await db.select().from(classSession).where(eq(classSession.id, input.classId)) : [];
  const a = c ? acceso(e, c, now, await getBookingRules(db)) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!a.nota) throw new UserFacingError(SIN_PERMISO);
  await db
    .update(classSession)
    .set({ staffNote: note, staffNoteAt: note ? now : null, staffNoteBy: note ? e.id : null })
    .where(eq(classSession.id, c.id));
  return { note };
}
