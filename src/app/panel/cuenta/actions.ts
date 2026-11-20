'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { runAction, type ActionResult } from '@/lib/action-result';
import { setEmailOnRequests, setMyName } from '@/lib/accounts/self';

/** Mi cuenta › Guardar nombre. En "Ver como" no guarda (lo frena runAction). */
export async function setMyNameAction(name: string): Promise<ActionResult<string>> {
  const r = await runAction((actor) => setMyName(db, actor, { name }));
  if (r.ok) revalidatePath('/panel', 'layout'); // el nombre sale en el menú y en "Más"
  return r;
}

/** Mi cuenta › Avisos por correo. Devuelve cómo quedó. En "Ver como" no guarda (lo frena runAction). */
export async function setEmailOnRequestsAction(on: boolean): Promise<ActionResult<boolean>> {
  const r = await runAction((actor) => setEmailOnRequests(db, actor, on === true));
  if (r.ok) revalidatePath('/panel/cuenta');
  return r;
}
