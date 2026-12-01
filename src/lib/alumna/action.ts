import 'server-only';
import type { ActionResult } from '@/lib/action-result';
import { getAlumna } from '@/lib/alumna/session';
import type { Alumna } from '@/lib/alumna/student';
import { CONCURRENT_CHANGE, UserFacingError, isConcurrencyFailure } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';

export const SESSION_CLOSED = 'Tu sesión se cerró. Entra de nuevo.';

type Options = {
  /** También para una alumna que aún no completa sus datos (la acción que los guarda). */
  allowIncomplete?: boolean;
  /**
   * Lleva datos personales (Tus datos) o de salud: si falla, al registro del servidor solo va el tipo de error y
   * el código de Postgres, nunca lo escrito. Un error de Drizzle trae en su mensaje (y en su pila) los valores de la consulta.
   */
  sensitive?: boolean;
};

/** El tipo de error sin su mensaje: «DrizzleQueryError» y no «Error». */
function errorKind(err: unknown): string {
  if (!(err instanceof Error)) return typeof err;
  return err.name !== 'Error' ? err.name : err.constructor.name;
}

/** El código de Postgres ("23505"), también si viene envuelto en `cause`. No trae datos de la alumna. */
function pgCode(err: unknown): string | undefined {
  let e: unknown = err;
  for (let i = 0; e && i < 4; i++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

/**
 * Envuelve cada acción de servidor de la alumna: lee quién es de su sesión (nunca de lo que manda el
 * navegador) y traduce los errores a palabras simples.
 */
export async function runAlumnaAction<T>(fn: (alumna: Alumna) => Promise<T>, opts: Options = {}): Promise<ActionResult<T>> {
  const alumna = await getAlumna();
  if (!alumna) return { ok: false, message: SESSION_CLOSED };
  if (!alumna.profileComplete && !opts.allowIncomplete) return { ok: false, message: 'Primero completa tus datos.' };
  try {
    return { ok: true, data: await fn(alumna) };
  } catch (err) {
    if (err instanceof UserFacingError) return { ok: false, message: err.message, field: err.field };
    if (isConcurrencyFailure(err)) return { ok: false, message: CONCURRENT_CHANGE };
    // Un error de la base puede traer dentro lo que se iba a guardar.
    if (opts.sensitive) console.error('[alumna] falló una acción con datos personales:', errorKind(err), pgCode(err) ?? '');
    else console.error(err);
    return { ok: false, message: GENERIC_ERROR };
  }
}
