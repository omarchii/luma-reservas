import { DrizzleQueryError } from 'drizzle-orm';
import { CambioMientrasError } from '@/lib/ajustes/marca';
import { errorSummary } from '@/lib/alumna/safe-log';
import { CajaError } from '@/lib/caja/errores';
import { CONCURRENT_CHANGE, ConLoGuardadoError, ConflictError, UserFacingError, isConcurrencyFailure, type ErrorCode } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';
import { requireMember, requirePanelSession, type Member } from '@/lib/session';
import { assertWritable } from '@/lib/view-as';

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      message: string;
      field?: string;
      code?: ErrorCode;
      conflictKeys?: string[];
      /** Con «Alguien cambió esto mientras lo veías.» (plan de la 2b, decisión 13): lo que hay ahora, para volver a pintar. */
      actual?: unknown;
    };

/**
 * Lo que se anota de un error (casos de Fable del panel, 17, y su revisión): lo de `errorSummary` (el tipo y el código
 * de Postgres, nunca un mensaje: Postgres pone el valor en el suyo, «invalid input syntax for type uuid: "…"») y, de un
 * error de Drizzle, su SQL sin los parámetros (los valores van como $1). Ni el mensaje ni `params`: ahí pueden ir el
 * texto de una nota o algo de salud, y nunca van al registro del servidor.
 */
export function errorParaElRegistro(err: unknown): { error: string; sql?: string } {
  // Por la clase: en drizzle-orm 0.45 su `name` es «Error».
  const query = err instanceof DrizzleQueryError ? err.query : undefined;
  return { error: errorSummary(err), ...(typeof query === 'string' ? { sql: query.slice(0, 500) } : {}) };
}

/** Traduce un error a lo que ve la persona. Lo que no es para mostrar se anota en el servidor (sin los parámetros). */
export function toActionError(err: unknown): Extract<ActionResult, { ok: false }> {
  if (err instanceof UserFacingError) {
    const conflict = err instanceof ConflictError;
    return {
      ok: false,
      message: err.message,
      field: err.field,
      code: err.code,
      ...(conflict && err.keys ? { conflictKeys: err.keys } : {}),
      // Solo el choque de marca trae lo nuevo: lo lee quien ya tiene el permiso de la pieza (el servicio lo revisó antes).
      ...(err instanceof CambioMientrasError ? { actual: err.actual } : {}),
      // La venta que ya había quedado, con su forma de pago (caso 15 del dinero): solo para la misma alumna (`ventaHecha`).
      ...(err instanceof ConLoGuardadoError ? { actual: err.actual } : {}),
      // Cómo está la venta ahora (`CAMBIO` de Caja, 3c): el servicio ya revisó que la persona puede verla.
      ...(err instanceof CajaError && err.actual !== undefined ? { actual: err.actual } : {}),
    };
  }
  // Interbloqueo o choque de transacciones: no es culpa de nadie, basta con volver a intentar.
  if (isConcurrencyFailure(err)) {
    console.warn('Choque de transacciones', errorParaElRegistro(err));
    return { ok: false, message: CONCURRENT_CHANGE };
  }
  console.error('Error en una acción', errorParaElRegistro(err));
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
