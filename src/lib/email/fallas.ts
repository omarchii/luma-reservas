/*
 * Por qué no salió un correo. Los estados y los nombres son los de Resend (https://resend.com/docs/api-reference/errors,
 * leída el 2026-12-24).
 */

/** Resend contestó que no. El mensaje puede traer el correo: al registro solo va `errorSummary` (tipo y estado). */
export class ResendError extends Error {
  constructor(
    readonly status: number,
    /** El `name` del cuerpo («daily_quota_exceeded»), o null si no se pudo leer. */
    readonly codigo: string | null,
    cuerpo: string,
  ) {
    super(`Resend respondió ${status}: ${cuerpo}`);
    this.name = 'ResendError';
  }
}

/**
 * - `cupo`: se acabaron los correos del día o del mes. Resend no lo guarda ni lo reintenta.
 * - `pasajera`: puede salir en un momento (muchas peticiones, Resend caído o sin responder).
 * - `cuenta`: la llave o el dominio; no sale ninguno hasta que se arregle.
 * - `correo`: rechazó ese correo (mal escrito); los demás salen.
 * - `otra`: no es del proveedor.
 */
export type ClaseDeFalla = 'cupo' | 'pasajera' | 'cuenta' | 'correo' | 'otra';

const CUPO_DEL_DIA = 'daily_quota_exceeded';
const CUPO_DEL_MES = 'monthly_quota_exceeded';

export function claseDeFalla(err: unknown): ClaseDeFalla {
  if (err instanceof ResendError) {
    if (err.codigo === CUPO_DEL_DIA || err.codigo === CUPO_DEL_MES) return 'cupo';
    if (err.status === 429 || err.status >= 500 || err.codigo === 'concurrent_idempotent_requests') return 'pasajera';
    // «API key is invalid» llega también con 400.
    if (err.status === 401 || err.status === 403 || /API key/i.test(err.message)) return 'cuenta';
    return 'correo';
  }
  if (!(err instanceof Error)) return 'otra';
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'pasajera';
  // Así dice `fetch` que no hubo red o que se cortó a la mitad.
  return err instanceof TypeError && /^(fetch failed|terminated)$/.test(err.message) ? 'pasajera' : 'otra';
}

/**
 * ¿Es seguro que ese correo no salió? Solo si lo dijo Resend, con su `name`. Sin respuesta, con la de un intermediario o con
 * otro intento igual en camino no se sabe.
 */
export const contestoQueNo = (err: unknown) => err instanceof ResendError && err.codigo !== null && err.codigo !== 'concurrent_idempotent_requests';

/** El cupo del mes no vuelve a las 7 PM: esperar a esa hora no sirve. */
export const esCupoDelMes = (err: unknown) => err instanceof ResendError && err.codigo === CUPO_DEL_MES;
