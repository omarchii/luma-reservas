import { pagePath } from '@/lib/publish/page-path';
import type { PublishView } from '@/lib/publish/view-types';

/** Cómo terminó la publicación que se siguió desde esta pestaña. */
export type Outcome = { type: 'ok'; when: string; items: string[]; path: string } | { type: 'fail' } | null;

/** La publicación que se sigue y lo que se iba a publicar (para la pantalla de "¡Listo!"). */
export type Watching = { numero: number; items: string[]; path: string } | null;

/**
 * Un paso de seguir la publicación con la vista más nueva, venga de una consulta, de una acción o del layout.
 * Quien no puede publicar no sigue nada ni recibe resultado. Si la que se seguía ya no está en curso,
 * terminó: bien si es la última lista, mal si no. Una que empezó en otra pestaña u otra persona también se sigue.
 */
export function followStep(watching: Watching, next: PublishView): { watching: Watching; result: Outcome } {
  if (!next.canPublish) return { watching: null, result: null };
  let result: Outcome = null;
  let w = watching;
  if (w && next.running?.numero !== w.numero) {
    result = next.lastDone?.numero === w.numero ? { type: 'ok', when: next.lastDone.when, items: w.items, path: w.path } : { type: 'fail' };
    w = null;
  }
  if (next.running && !w) w = { numero: next.running.numero, items: next.changes.map((c) => c.summary), path: pagePath(next.changes.map((c) => c.target)) };
  return { watching: w, result };
}

/**
 * Contador de "épocas": cada acción (publicar, regresar, deshacer) o vista nueva del servidor abre una época.
 * Una consulta que salió en una época anterior trae datos viejos y se descarta.
 */
export function createEpoch() {
  let n = 0;
  return {
    bump: () => ++n,
    current: () => n,
    isCurrent: (e: number) => e === n,
  };
}

/**
 * La revisión se cerró (se salió de la página o se cerró el panel lateral): "¡Listo!" ya se vio y se borra,
 * para que no vuelva a salir al abrirla otra vez. Una falla se queda: la tarjeta del teléfono la sigue mostrando.
 */
export function outcomeAfterReviewClosed(outcome: Outcome): Outcome {
  return outcome?.type === 'ok' ? null : outcome;
}
