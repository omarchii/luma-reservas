import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { normalizePhone } from '@/lib/phone';
import { parseInput } from '@/lib/validation';

const text = (empty: string) => z.string({ error: 'Revisa los datos.' }).trim().min(1, empty).max(60, 'Es muy largo. Usa hasta 60 letras.');

export const profileSchema = z.object(
  {
    name: text('Escribe tu nombre.'),
    lastName: text('Escribe tu apellido.'),
    phone: z
      .string({ error: 'Revisa los datos.' })
      .trim()
      .min(1, 'Escribe tu celular.')
      .transform((v, ctx) => {
        const phone = /[^+\d\s().-]/.test(v) || v.length > 40 ? null : normalizePhone(v);
        if (!phone) {
          ctx.addIssue({ code: 'custom', message: 'Revisa tu celular: le faltan o le sobran números.' });
          return z.NEVER;
        }
        return phone.display;
      }),
    /** "1995-03-14". Que sea un día de verdad se revisa al guardar, con la fecha de hoy. */
    birthDate: z.string({ error: 'Revisa los datos.' }).regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe tu fecha de nacimiento.'),
  },
  { error: 'Revisa los datos.' },
);

export type ProfileInput = z.input<typeof profileSchema>;

function isRealDate(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Guarda los datos de «¿Cómo te llamas?». La primera vez anota también que aceptó Términos y Privacidad
 * (cuándo y qué versión) y desde cuándo es alumna.
 */
export async function saveProfile(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(profileSchema, raw);
  const today = studioDate(now);
  if (!isRealDate(input.birthDate) || input.birthDate > today || input.birthDate < '1900-01-01') {
    throw new UserFacingError('Revisa tu fecha de nacimiento.', 'birthDate');
  }
  const [current] = await db.select({ termsAcceptedAt: student.termsAcceptedAt, memberSince: student.memberSince }).from(student).where(eq(student.id, studentId));
  if (!current) throw new UserFacingError('No encontramos tu cuenta. Entra de nuevo.');
  await db
    .update(student)
    .set({
      ...input,
      // Los términos se aceptan una vez. Cambiar un dato después no mueve esa fecha.
      ...(current.termsAcceptedAt ? {} : { termsAcceptedAt: now, termsVersion: TERMS_VERSION }),
      memberSince: current.memberSince ?? today,
      updatedAt: now,
    })
    .where(eq(student.id, studentId));
}

type ProfileFields = Pick<typeof student.$inferSelect, 'name' | 'lastName' | 'phone' | 'birthDate' | 'termsAcceptedAt'>;

/** Sin sus datos completos y los términos aceptados no puede usar la app: se le pide «¿Cómo te llamas?». */
export function isProfileComplete(s: ProfileFields): boolean {
  return !!s.name.trim() && !!s.lastName.trim() && !!s.phone && !!s.birthDate && !!s.termsAcceptedAt;
}

/** Google da el nombre completo: la primera palabra va a «Nombre» y el resto a «Apellido», para que ella lo corrija. */
export function splitName(full: string): { name: string; lastName: string } {
  const [name = '', ...rest] = full.trim().split(/\s+/).filter(Boolean);
  return { name, lastName: rest.join(' ') };
}
