/**
 * A dónde va el foco cuando la solicitud cambia de pantalla ahí mismo (aprobar, pedir un ajuste o deshacer).
 * Se guarda en memoria del navegador: al abrir la solicitud desde la lista o al recargar no hay nada pendiente,
 * así que el título no toma el foco.
 */
export const REVIEW_TITLE_ID = 'review-title';

type Target = 'respuesta' | 'revision';
let pending: Target | null = null;

/** La pantalla siguiente debe poner el foco en su título. */
export function focusNext(target: Target) {
  pending = target;
}

/** true (una sola vez) si a esta pantalla le toca tomar el foco. */
export function takeFocus(target: Target): boolean {
  if (pending !== target) return false;
  pending = null;
  return true;
}
