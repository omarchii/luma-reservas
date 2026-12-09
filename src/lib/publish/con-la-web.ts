import { after } from 'next/server';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { reconstruirAlGuardar } from './reconstruir';

/**
 * Para las acciones de lo que sale en la web al momento (paquetes, el horario de siempre, Términos y Privacidad; esconder,
 * quitar o volver a enseñar a una coach): si se guardó, después de responder se pide reconstruirla (decisión 9). `toca`,
 * si viene, dice si lo guardado sale en la web (un texto: solo si cambió y no es el permiso de salud).
 * `reconstruirAlGuardar` nunca lanza y junta las guardadas seguidas en una corrida (M-4 de la revisión de la 2.6); lo que
 * no salga queda pendiente y lo vuelve a pedir el reloj.
 */
export function conLaWeb<T>(r: ActionResult<T>, toca: (data: T) => boolean = () => true): ActionResult<T> {
  if (r.ok && toca(r.data)) after(() => reconstruirAlGuardar(db, new Date()));
  return r;
}
