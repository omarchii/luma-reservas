'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { runAction, type ActionResult } from '@/lib/action-result';
import { setTextSize, type TextSize } from '@/lib/accounts/text-size';

/** Guarda el tamaño de letra de la persona. En "Ver como" no guarda (lo frena runAction). */
export async function setTextSizeAction(size: string): Promise<ActionResult<TextSize>> {
  const r = await runAction((actor) => setTextSize(db, actor, size));
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}
