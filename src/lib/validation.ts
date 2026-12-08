import { z } from 'zod';
import { UserFacingError } from '@/lib/errors';

/** Valida con zod y convierte el primer error en un UserFacingError con la ruta del campo ("renglones.0.horas"). */
export function parseInput<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const r = schema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    const field = issue && issue.path.length ? issue.path.map(String).join('.') : undefined;
    throw new UserFacingError(issue?.message ?? 'Revisa los datos.', field);
  }
  return r.data;
}

// Cualquier uuid que Postgres acepte (z.guid no revisa la versión): así un id raro no rompe la consulta.
const uuidSchema = z.guid();
export const isUuid = (v: unknown): v is string => uuidSchema.safeParse(v).success;

/**
 * La forma del id de una alumna: `student.id` es texto y lo crea Better Auth de la alumna (`generateId`: 32 letras y
 * números), no es uuid. Se acepta un poco más (guion, guion bajo, hasta 64) por si cambia; lo demás no llega a la base.
 */
export const STUDENT_ID = /^[A-Za-z0-9_-]{1,64}$/;
export const isStudentId = (v: unknown): v is string => typeof v === 'string' && STUDENT_ID.test(v);

/** Lo que se escribe pero no se ve: caracteres de control (C0, DEL, C1) y espacios de ancho cero (ZWSP, ZWNJ, ZWJ, WJ, BOM). */
const INVISIBLES = /[\p{Cc}\u200B-\u200D\u2060\uFEFF]/gu;

/** ¿El texto queda vacío sin espacios ni invisibles? Así una nota de puro ancho cero cuenta como vacía, igual que una de espacios. */
export const sinTextoVisible = (v: string): boolean => v.replace(INVISIBLES, '').trim() === '';
