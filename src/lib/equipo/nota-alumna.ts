import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentNote } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { isStudentId, sinTextoVisible } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';

/** Lo más largo de la nota de una alumna: dos renglones de la ficha (decisión 12). */
export const NOTA_ALUMNA_MAX = 280;

/**
 * La nota del equipo sobre una alumna (D-36, 4): la escriben quienes tienen «Escribir la nota de una alumna» (Gerencia y
 * Recepción). Una sola: quien guarda al último la reemplaza; vacía, se borra. La bitácora dice que cambió, nunca el texto.
 * Solo con la cuenta activa: con la ficha abierta de una que ya se borró, no se le vuelve a escribir nada.
 */
export async function guardarNotaAlumna(db: Db, e: Equipo, input: { studentId: string; text: string }, now: Date) {
  puede(e, 'alumnas.nota');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  // Solo espacios o invisibles (ancho cero, control) es una nota vacía: se borra.
  const text = sinTextoVisible(input.text) ? '' : input.text.trim();
  if ([...text].length > NOTA_ALUMNA_MAX) throw new UserFacingError(`Es muy larga. Usa hasta ${NOTA_ALUMNA_MAX} letras.`, 'text');
  return db.transaction(async (tx) => {
    const [s] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(and(eq(student.id, input.studentId), eq(student.active, true))).for('no key update');
    if (!s) throw new UserFacingError(NO_ALUMNA);
    if (text) {
      await tx
        .insert(studentNote)
        .values({ studentId: input.studentId, text, updatedAt: now, updatedBy: e.id })
        .onConflictDoUpdate({ target: studentNote.studentId, set: { text, updatedAt: now, updatedBy: e.id } });
    } else {
      const borradas = await tx.delete(studentNote).where(eq(studentNote.studentId, input.studentId)).returning({ id: studentNote.studentId });
      // Sin nota que borrar no hay nada que contar: la bitácora no dice «Borró la nota».
      if (borradas.length === 0) return { text: null };
    }
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.nota', entity: 'alumna', entityId: input.studentId,
      summary: `${text ? 'Cambió' : 'Borró'} la nota de ${`${s.name} ${s.lastName}`.trim()}`,
    });
    return { text: text || null };
  });
}
