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
