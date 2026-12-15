import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { normalizePhone } from '@/lib/phone';
import { parseInput } from '@/lib/validation';

/*
 * El contacto de emergencia de la alumna (primera crítica, PC5; Decidido 1). Vive en `student`, aparte de su salud: lo
 * escribe ella en Mis datos y el equipo lo lee con el permiso de salud (`saludDe`, src/lib/equipo/dia.ts). Borrar sus datos
 * de salud no lo toca. Nada de aquí va a la bitácora ni al registro del servidor.
 */

/** Nombre hasta 80 letras y celular que se pueda leer; los dos pueden ir vacíos (así se quita). La revisión de siempre. */
export const contactoSchema = z.object(
  {
    emergencyName: z.string({ error: 'Revisa los datos.' }).trim().max(80, 'Es muy largo. Usa hasta 80 letras.'),
    emergencyPhone: z
      .string({ error: 'Revisa los datos.' })
      .trim()
      .transform((v, ctx) => {
        if (!v) return '';
        const phone = /[^+\d\s().-]/.test(v) || v.length > 40 ? null : normalizePhone(v);
        if (!phone) {
          ctx.addIssue({ code: 'custom', message: 'Revisa el celular de tu contacto: le faltan o le sobran números.' });
          return z.NEVER;
        }
        return phone.display;
      }),
  },
  { error: 'Revisa los datos.' },
);

export type ContactoEmergencia = { nombre: string; telefono: string };

/** Mis datos › «Tu contacto de emergencia» › «Guardar». */
export async function saveEmergencyContact(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(contactoSchema, raw);
  const rows = await db.update(student).set({ ...input, updatedAt: now }).where(eq(student.id, studentId)).returning({ id: student.id });
  if (rows.length === 0) throw new UserFacingError('No encontramos tu cuenta. Entra de nuevo.');
}

/** El contacto de varias alumnas, para el equipo (`saludDe`). Las que no tienen no vienen. */
export async function getEmergencyContacts(db: DbOrTx, studentIds: string[]): Promise<Map<string, ContactoEmergencia>> {
  if (studentIds.length === 0) return new Map();
  const rows = await db
    .select({ id: student.id, nombre: student.emergencyName, telefono: student.emergencyPhone })
    .from(student)
    .where(inArray(student.id, [...new Set(studentIds)]));
  return new Map(rows.filter((r) => r.nombre || r.telefono).map((r) => [r.id, { nombre: r.nombre, telefono: r.telefono }]));
}
