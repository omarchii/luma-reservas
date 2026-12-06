import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, type Equipo } from './acceso';

export const NOTA_MAX = 140;
const CANCELADA = 'El estudio canceló esta clase.';

/**
 * Guarda la nota de la clase (solo equipo; decisión 8): una por clase, quien guarda al último la reemplaza. Se recorta
 * antes de validar; vacía (o solo espacios, que la CHECK de la base dejaría pasar) la borra, con su autora y su hora.
 * La ven quienes ven la clase y nunca llega a la alumna. El texto no va a la bitácora ni al registro del servidor.
 */
export async function guardarNota(db: Db, e: Equipo, input: { classId: string; text: string }, now: Date): Promise<{ note: string | null }> {
  const note = input.text.trim() || null;
  // Por letras, como `char_length` de Postgres (un emoji cuenta una; igual que en `booking/freeze.ts`).
  if (note && [...note].length > NOTA_MAX) throw new UserFacingError(`Es muy larga. Usa hasta ${NOTA_MAX} letras.`, 'text');
  const [c] = isUuid(input.classId) ? await db.select().from(classSession).where(eq(classSession.id, input.classId)) : [];
  const a = c ? acceso(e, c, now, await getBookingRules(db)) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  // Como en `lista.ts`: a quien ve la clase se le dice que el estudio la canceló, antes que hablarle de permisos.
  if (c.status !== 'programada') throw new UserFacingError(CANCELADA);
  if (!a.nota) throw new UserFacingError(SIN_PERMISO);
  // Solo si sigue en pie: si alguien la canceló entre la lectura y aquí, no se escribe nada.
  const hecho = await db
    .update(classSession)
    .set({ staffNote: note, staffNoteAt: note ? now : null, staffNoteBy: note ? e.id : null })
    .where(and(eq(classSession.id, c.id), eq(classSession.status, 'programada')))
    .returning({ id: classSession.id });
  if (hecho.length === 0) throw new UserFacingError(CANCELADA);
  return { note };
}
