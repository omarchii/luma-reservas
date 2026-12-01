/*
 * Lo que se puede escribir en el registro del servidor de un error de la alumna. Un error de Drizzle trae en su
 * mensaje (y en su pila) la consulta con sus valores: sus datos, lo de salud o el token de su sesión. De él solo
 * se anotan el tipo y el código de Postgres.
 */

/** El tipo de error sin su mensaje: «DrizzleQueryError» y no «Error». */
export function errorKind(err: unknown): string {
  if (!(err instanceof Error)) return typeof err;
  return err.name !== 'Error' ? err.name : err.constructor.name;
}

/** El código de Postgres ("23505"), también si viene envuelto en `cause`. No trae datos de la alumna. */
export function pgCode(err: unknown): string | undefined {
  let e: unknown = err;
  for (let i = 0; e && i < 4; i++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

/** «DrizzleQueryError 23505»: el tipo de error y, si lo hay, el código de Postgres. */
export const errorSummary = (err: unknown) => [errorKind(err), pgCode(err)].filter(Boolean).join(' ');
