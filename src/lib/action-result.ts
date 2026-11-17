import { CONCURRENT_CHANGE, ConflictError, UserFacingError, isConcurrencyFailure } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';
import { requireMember, type Member } from '@/lib/session';

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; message: string; field?: string; code?: 'conflict' };

/** Traduce un error a lo que ve la persona. Lo que no es para mostrar se anota en el servidor. */
export function toActionError(err: unknown): Extract<ActionResult, { ok: false }> {
  if (err instanceof UserFacingError) {
    return { ok: false, message: err.message, field: err.field, code: err instanceof ConflictError ? 'conflict' : undefined };
  }
  // Interbloqueo o choque de transacciones: no es culpa de nadie, basta con volver a intentar.
  if (isConcurrencyFailure(err)) {
    console.warn('Choque de transacciones', err);
    return { ok: false, message: CONCURRENT_CHANGE };
  }
  console.error(err);
  return { ok: false, message: GENERIC_ERROR };
}

/** Envuelve una server action: lee la sesión, corre el servicio y traduce errores a palabras simples. */
export async function runAction<T>(fn: (actor: Member) => Promise<T>): Promise<ActionResult<T>> {
  // Fuera del try a propósito: redirect() lanza un error especial de Next que no se debe atrapar.
  const actor = await requireMember();
  try {
    return { ok: true, data: await fn(actor) };
  } catch (err) {
    return toActionError(err);
  }
}
