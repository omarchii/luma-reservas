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

function issue(id: string, a: Active, duration: number) {
  toast(a.message, {
    id,
    duration,
    action: a.action,
    onDismiss: () => active.delete(id),
    onAutoClose: () => active.delete(id),
  });
}

export function showUndo(message: string, undo: () => Promise<ActionResult<unknown>>, done = 'Listo, quedó como estaba.') {
  const id = `undo-${++seq}`;
  const a: Active = {
    message,
    action: {
      label: 'Deshacer',
      onClick: () => {
        void undo()
          .then((r) => (r.ok ? toast.success(done) : toast.error(r.message || GENERIC_ERROR)))
          .catch(() => toast.error(GENERIC_ERROR));
      },
    },
  };
  active.set(id, a);
  issue(id, a, UNDO_MS);
}

/** El foco entró al aviso: sin tiempo límite mientras se queda ahí (WCAG 2.2.1). */
export function pauseUndoToasts() {
  for (const [id, a] of active) issue(id, a, Infinity);
}

/** El foco salió del aviso: vuelve a correr el tiempo completo. */
export function resumeUndoToasts() {
  for (const [id, a] of active) issue(id, a, UNDO_MS);
}
