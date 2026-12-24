import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { CONTACTO_FALTA_CELULAR, CONTACTO_FALTA_NOMBRE, faltaAlContacto } from '@/lib/alumna/mis-datos';
import { UserFacingError } from '@/lib/errors';
import { normalizePhone } from '@/lib/phone';
import { parseInput, sinTextoVisible } from '@/lib/validation';

/*
 * El contacto de emergencia de la alumna (primera crítica, PC5; Decidido 1). Vive en `student`, aparte de su salud: lo
 * escribe ella en Mis datos y el equipo lo lee con el permiso de salud (`saludDe`, src/lib/equipo/dia.ts). Borrar sus datos
 * de salud no lo toca. Nada de aquí va a la bitácora ni al registro del servidor.
 */

/**
 * Nombre hasta 80 letras y celular que se pueda leer. Van juntos (usuario, 2026-12-16): uno sin el otro no se guarda y el
 * error va en el que falta; los dos vacíos quitan el contacto. Lo que la 0028 copió a medias se queda como está hasta que
 * ella lo cambie.
 */
export const contactoSchema = z
  .object(
  {
    emergencyName: z.string({ error: 'Revisa los datos.' }).trim().max(80, 'Es muy largo. Usa hasta 80 letras.').transform((v) => (sinTextoVisible(v) ? '' : v)),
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
  )
  .superRefine((v, ctx) => {
    const falta = faltaAlContacto(v.emergencyName, v.emergencyPhone);
    if (falta) ctx.addIssue({ code: 'custom', path: [falta], message: falta === 'emergencyName' ? CONTACTO_FALTA_NOMBRE : CONTACTO_FALTA_CELULAR });
  });

export type ContactoEmergencia = { nombre: string; telefono: string };

/** Mis datos › «Tu contacto de emergencia» › «Guardar». Solo con la cuenta activa: en una borrada no vuelve a escribirse. */
export async function saveEmergencyContact(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(contactoSchema, raw);
  const rows = await db.update(student).set({ ...input, updatedAt: now }).where(and(eq(student.id, studentId), eq(student.active, true))).returning({ id: student.id });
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
