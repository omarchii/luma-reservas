import type { CodigoCaja } from '@/lib/caja/errores';

/**
 * Lo que la pantalla necesita saber, además del texto: `conflict`, otra persona guardó antes; `ya_es_tarde`, al cancelar
 * se hizo tarde mientras se preguntaba y hay que volver a preguntar con el texto de tarde; `correo_existe`, el correo ya es
 * de otra alumna (alta o datos desde el panel) y la pantalla ofrece abrir su ficha; `falta_codigo`, Mis datos de la alumna
 * pide antes el código al correo de hoy (caso 15 del acceso, email-change.ts); `CodigoCaja`, los de Caja (3c), con su texto
 * en `src/lib/caja/errores.ts`.
 */
export type ErrorCode = 'conflict' | 'ya_es_tarde' | 'correo_existe' | 'falta_codigo' | CodigoCaja;

/** Error cuyo mensaje se puede mostrar tal cual en pantalla (español simple). */
export class UserFacingError extends Error {
  /** Campo del formulario al que se refiere el error, si lo hay (por ejemplo 'email'). */
  readonly field?: string;
  declare readonly code?: ErrorCode;
  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
    this.name = 'UserFacingError';
  }
}

/** Otra persona guardó lo mismo después de que se abrió el formulario. */
export class ConflictError extends UserFacingError {
  readonly code = 'conflict' as const;
  constructor(
    message = 'Alguien más cambió esto hace un momento.',
    /** Grupos que chocaron, cuando se guardan varios a la vez. */
    readonly keys?: string[],
  ) {
    super(message);
    this.name = 'ConflictError';
  }
}

/** Revisa el código de error de Postgres, también si viene envuelto en `cause` (Drizzle, PGlite, pg). */
export function isPgCode(err: unknown, code: string): boolean {
  let e: unknown = err;
  for (let i = 0; e && i < 4; i++) {
    if ((e as { code?: unknown }).code === code) return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

export const isUniqueViolation = (err: unknown) => isPgCode(err, '23505');

/** Un borrado que frena una llave `ON DELETE RESTRICT`: Postgres 18 (el de PGlite) da 23001; Postgres 17, 23503. */
export const frenaElBorrado = (err: unknown) => isPgCode(err, '23001') || isPgCode(err, '23503');

export const CONCURRENT_CHANGE = 'Alguien más estaba cambiando esto al mismo tiempo. Intenta de nuevo.';

/** Dos transacciones se esperaron entre sí (40P01) o no se pudieron ordenar (40001): basta con volver a intentar. */
export const isConcurrencyFailure = (err: unknown) => isPgCode(err, '40P01') || isPgCode(err, '40001');

/** La lista del equipo ya no es la que vio la pantalla. */
export class ListChangedError extends UserFacingError {
  constructor(message: string) {
    super(message);
    this.name = 'ListChangedError';
  }
}

/**
 * Un error que trae lo que ya está guardado, para enseñarlo (`toActionError` lo pasa en `actual`). La venta repetida dice con
 * qué forma quedó la primera (caso 15 del dinero, 2026-12-12): solo a quien manda el mismo `ventaId` para la misma alumna.
 */
export class ConLoGuardadoError extends UserFacingError {
  constructor(
    message: string,
    readonly actual: unknown,
  ) {
    super(message);
    this.name = 'ConLoGuardadoError';
  }
}
