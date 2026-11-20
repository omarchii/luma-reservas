'use client';

import { toast } from 'sonner';
import type { ActionResult } from '@/lib/action-result';
import { GENERIC_ERROR } from '@/lib/messages';

/**
 * Deshacer en lugar de preguntar (spec P3): el aviso dura 7 s. Sonner detiene el tiempo mientras el cursor
 * está encima del aviso o la pestaña está oculta; el foco del teclado por sí solo no lo detiene.
 */
export const UNDO_MS = 7000;

export function showUndo(message: string, undo: () => Promise<ActionResult<unknown>>, done = 'Listo, quedó como estaba.') {
  toast(message, {
    duration: UNDO_MS,
    action: {
      label: 'Deshacer',
      onClick: () => {
        void undo()
          .then((r) => (r.ok ? toast.success(done) : toast.error(r.message || GENERIC_ERROR)))
          .catch(() => toast.error(GENERIC_ERROR));
      },
    },
  });
}
