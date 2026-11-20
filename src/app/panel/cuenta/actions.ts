'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { runAction, type ActionResult } from '@/lib/action-result';
import { setMyName } from '@/lib/accounts/self';

/** Mi cuenta › Guardar nombre. En "Ver como" no guarda (lo frena runAction). */
export async function setMyNameAction(name: string): Promise<ActionResult<string>> {
  const r = await runAction((actor) => setMyName(db, actor, { name }));
  if (r.ok) revalidatePath('/panel', 'layout'); // el nombre sale en el menú y en "Más"
  return r;
}
