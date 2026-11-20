import { CONCURRENT_CHANGE, ConflictError, UserFacingError, isConcurrencyFailure } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';
import { requireMember, requirePanelSession, type Member } from '@/lib/session';
import { assertWritable } from '@/lib/view-as';

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; message: string; field?: string; code?: 'conflict'; conflictKeys?: string[] };

/** Traduce un error a lo que ve la persona. Lo que no es para mostrar se anota en el servidor. */
export function toActionError(err: unknown): Extract<ActionResult, { ok: false }> {
  if (err instanceof UserFacingError) {
    const conflict = err instanceof ConflictError;
    return { ok: false, message: err.message, field: err.field, code: conflict ? 'conflict' : undefined, ...(conflict && err.keys ? { conflictKeys: err.keys } : {}) };
  }
  // Interbloqueo o choque de transacciones: no es culpa de nadie, basta con volver a intentar.
  if (isConcurrencyFailure(err)) {
    console.warn('Choque de transacciones', err);
    return { ok: false, message: CONCURRENT_CHANGE };
  }
  console.error(err);
  return { ok: false, message: GENERIC_ERROR };
}

/**
 * Envuelve una server action que guarda: lee la sesión, corre el servicio con la cuenta real y traduce
 * errores a palabras simples. En "Ver como" no deja guardar nada.
 */
export async function runAction<T>(fn: (actor: Member) => Promise<T>): Promise<ActionResult<T>> {
  // Fuera del try a propósito: redirect() lanza un error especial de Next que no se debe atrapar.
  const session = await requirePanelSession();
  try {
    return { ok: true, data: await fn(assertWritable(session)) };
  } catch (err) {
    return toActionError(err);
  }
}

/**
 * Para server actions que solo leen (por ejemplo "Ver lo nuevo"): usa a la persona que ve la pantalla,
 * también en "Ver como", con sus permisos. Nunca guardar nada desde aquí.
 */
export async function runReadAction<T>(fn: (viewer: Member) => Promise<T>): Promise<ActionResult<T>> {
  const viewer = await requireMember();
  try {
    return { ok: true, data: await fn(viewer) };
  } catch (err) {
    return toActionError(err);
  }
}
