import { ConflictError, UserFacingError } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';
import { requireMember, type Member } from '@/lib/session';

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; message: string; field?: string; code?: 'conflict' };

/** Envuelve una server action: lee la sesión, corre el servicio y traduce errores a palabras simples. */
export async function runAction<T>(fn: (actor: Member) => Promise<T>): Promise<ActionResult<T>> {
  // Fuera del try a propósito: redirect() lanza un error especial de Next que no se debe atrapar.
  const actor = await requireMember();
  try {
    return { ok: true, data: await fn(actor) };
  } catch (err) {
    if (err instanceof UserFacingError) {
      return { ok: false, message: err.message, field: err.field, code: err instanceof ConflictError ? 'conflict' : undefined };
    }
    console.error(err);
    return { ok: false, message: GENERIC_ERROR };
  }
}
