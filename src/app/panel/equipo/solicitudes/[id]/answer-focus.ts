/**
 * A dónde va el foco cuando la solicitud cambia de pantalla ahí mismo (aprobar, pedir un ajuste o deshacer).
 * Se guarda en memoria del navegador, con el id de la solicitud y por 5 s: al abrir la solicitud desde la lista,
 * al recargar o al abrir otra solicitud no hay nada pendiente, así que el título no toma el foco.
 */
export const REVIEW_TITLE_ID = 'review-title';

const TTL_MS = 5_000;

type Target = 'respuesta' | 'revision';
let pending: { target: Target; id: string; at: number } | null = null;

/** La pantalla siguiente de esta solicitud debe poner el foco en su título. */
export function focusNext({ target, id }: { target: Target; id: string }) {
  pending = { target, id, at: Date.now() };
}

/** true (una sola vez) si a esta pantalla de esta solicitud le toca tomar el foco. */
export function takeFocus(target: Target, id: string): boolean {
  const p = pending;
  if (!p || p.target !== target || p.id !== id) return false;
  pending = null;
  return Date.now() - p.at <= TTL_MS;
}
