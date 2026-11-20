'use server';

import { db } from '@/db';
import { runAction, type ActionResult } from '@/lib/action-result';
import { setTextSize, type TextSize } from '@/lib/accounts/text-size';

/**
 * Guarda el tamaño de letra de la persona. En "Ver como" no guarda (lo frena runAction).
 * No vuelve a pintar el panel: Mi cuenta ya puso la letra y la cookie (applyTextSize) y la siguiente carga
 * completa la lee de la base. Así una respuesta vieja no pisa una elección más nueva.
 */
export async function setTextSizeAction(size: string): Promise<ActionResult<TextSize>> {
  return runAction((actor) => setTextSize(db, actor, size));
}
