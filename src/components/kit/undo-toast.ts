'use client';

import { toast } from 'sonner';
import type { ActionResult } from '@/lib/action-result';
import { GENERIC_ERROR } from '@/lib/messages';
import { siRedirige } from '@/lib/panel/sin-sesion';

/**
 * Deshacer en lugar de preguntar (spec P3): el aviso dura 7 s. El tiempo se detiene mientras el aviso
 * tiene el cursor (lo hace sonner) o el foco del teclado (lo hacemos aquí: pauseUndoToasts/resumeUndoToasts).
 * Al salir el foco, el aviso sigue con lo que le quedaba, no vuelve a empezar.
 * Lo mismo vale para cualquier aviso con un botón (`showAviso`, p. ej. el «Listo» con «Publicar»): sonner no
 * pausa con el foco del teclado, así que todo aviso con botón pasa por aquí.
 */
export const UNDO_MS = 7000;
/** Lo mínimo que le queda a un aviso al salir el foco, para que no desaparezca de golpe. */
const MIN_LEFT_MS = 1000;

/** `left`: lo que le queda; `startedAt`: cuándo empezó a correr con ese `left` (sin pausa). */
type Action = { label: string; onClick: () => void };
/** `listo`: con la palomita del «Listo» (toast.success); `normal`: sin ícono, como el de Deshacer. */
export type AvisoKind = 'normal' | 'listo';
type Active = { message: string; action: Action; kind: AvisoKind; left: number; startedAt: number };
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
  a.startedAt = Date.now();
  (a.kind === 'listo' ? toast.success : toast)(a.message, {
    id,
    duration,
    action: a.action,
    // Con «Más grande», el de «Deshacer» va sin palomita (bloque 11, punto 5; globals.css): solo él, no otros con botón.
    className: a.action.label === 'Deshacer' ? 'aviso-deshacer' : undefined,
    onDismiss: () => forget(id),
    onAutoClose: () => forget(id),
  });
}

/**
 * Muestra un aviso con un botón (`action`) que dura `UNDO_MS` y se pausa con el foco del teclado o el cursor.
 * El botón corre una sola vez aunque se toque de nuevo mientras el aviso se va. Devuelve su id (dismissUndo).
 */
export function showAviso(message: string, action: Action, kind: AvisoKind = 'normal'): string {
  const id = `undo-${++seq}`;
  let ran = false;
  const a: Active = {
    message,
    action: {
      label: action.label,
      onClick: () => {
        if (ran) return;
        ran = true;
        // Sonner cierra el aviso al pulsar la acción sin avisarnos: se olvida aquí para que no reviva.
        forget(id);
        action.onClick();
      },
    },
    kind,
    left: UNDO_MS,
    startedAt: 0,
  };
  // El foco ya no está en los avisos (Firefox no siempre manda blur): se reanudan, para que ninguno se quede sin límite.
  if (paused && !focusInToaster()) resumeUndoToasts();
  active.set(id, a);
  issue(id, a, paused ? Infinity : UNDO_MS);
  return id;
}

/**
 * Muestra el aviso con Deshacer. Devuelve su id, por si hay que quitarlo antes (dismissUndo). `done`: lo que dice al
 * quedar deshecho, o cómo armarlo con lo que devolvió deshacer. `kind`: `listo`, con la palomita (avisarListo).
 */
export function showUndo<T = unknown>(
  message: string,
  undo: () => Promise<ActionResult<T>>,
  done: string | ((data: T) => string) = 'Listo, quedó como estaba.',
  kind: AvisoKind = 'normal',
): string {
  return showAviso(
    message,
    {
      label: 'Deshacer',
      onClick: () => {
        void undo()
          .then((r) => (r.ok ? toast.success(typeof done === 'function' ? done(r.data) : done) : toast.error(r.message || GENERIC_ERROR)))
          // La sesión se venció: sin aviso de error, a Entrar (bloque 12).
          .catch(async (e: unknown) => {
            await siRedirige(e);
            toast.error(GENERIC_ERROR);
          });
      },
    },
    kind,
  );
}

/** Quita un aviso (de Deshacer o con botón) que ya no tiene sentido (por ejemplo, porque después se mandó otra cosa). */
export function dismissUndo(id: string) {
  forget(id);
  toast.dismiss(id);
}

/** El foco entró al aviso: sin tiempo límite mientras se queda ahí (WCAG 2.2.1). */
export function pauseUndoToasts() {
  if (paused) return;
  paused = true;
  const now = Date.now();
  for (const [id, a] of active) {
    // Se descuenta lo que ya corrió. Límite: si sonner ya lo tenía en pausa por el cursor, no lo sabemos y se
    // descuenta de más; por eso le queda al menos 1 s.
    a.left = Math.max(MIN_LEFT_MS, a.left - Math.max(0, now - a.startedAt));
    issue(id, a, Infinity);
  }
}

/** El foco salió del aviso: sigue con lo que le quedaba. */
export function resumeUndoToasts() {
  if (!paused) return;
  paused = false;
  for (const [id, a] of active) issue(id, a, a.left);
}
