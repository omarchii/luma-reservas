'use client';

import { toast } from 'sonner';
import type { ActionResult } from '@/lib/action-result';
import { GENERIC_ERROR } from '@/lib/messages';

/**
 * Deshacer en lugar de preguntar (spec P3): el aviso dura 7 s. El tiempo se detiene mientras el aviso
 * tiene el cursor (lo hace sonner) o el foco del teclado (lo hacemos aquí: pauseUndoToasts/resumeUndoToasts).
 */
export const UNDO_MS = 7000;

type Active = { message: string; action: { label: string; onClick: () => void } };
const active = new Map<string, Active>();
let seq = 0;
let paused = false;

/** Olvida un aviso; si ya no queda ninguno, nadie puede tener el foco en uno, así que se quita la pausa. */
function forget(id: string) {
  active.delete(id);
  if (active.size === 0) paused = false;
}

/** ¿El foco está de verdad dentro del contenedor de avisos? (Firefox no siempre manda blur al quitar un aviso.) */
function focusInToaster() {
  return typeof document !== 'undefined' && !!document.activeElement?.closest('[data-sonner-toaster]');
}

function issue(id: string, a: Active, duration: number) {
  toast(a.message, {
    id,
    duration,
    action: a.action,
    onDismiss: () => forget(id),
    onAutoClose: () => forget(id),
  });
}

/** Muestra el aviso con Deshacer. Devuelve su id, por si hay que quitarlo antes (dismissUndo). */
export function showUndo(message: string, undo: () => Promise<ActionResult<unknown>>, done = 'Listo, quedó como estaba.'): string {
  const id = `undo-${++seq}`;
  const a: Active = {
    message,
    action: {
      label: 'Deshacer',
      onClick: () => {
        // Sonner cierra el aviso al pulsar la acción sin avisarnos: se olvida aquí para que no reviva.
        forget(id);
        void undo()
          .then((r) => (r.ok ? toast.success(done) : toast.error(r.message || GENERIC_ERROR)))
          .catch(() => toast.error(GENERIC_ERROR));
      },
    },
  };
  if (paused && !focusInToaster()) paused = false;
  active.set(id, a);
  issue(id, a, paused ? Infinity : UNDO_MS);
  return id;
}

/** Quita un aviso de Deshacer que ya no tiene sentido (por ejemplo, porque después se mandó otra cosa). */
export function dismissUndo(id: string) {
  forget(id);
  toast.dismiss(id);
}

/** El foco entró al aviso: sin tiempo límite mientras se queda ahí (WCAG 2.2.1). */
export function pauseUndoToasts() {
  if (paused) return;
  paused = true;
  for (const [id, a] of active) issue(id, a, Infinity);
}

/** El foco salió del aviso: vuelve a correr el tiempo completo. */
export function resumeUndoToasts() {
  if (!paused) return;
  paused = false;
  for (const [id, a] of active) issue(id, a, UNDO_MS);
}
