'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { runAction, type ActionResult } from '@/lib/action-result';
import { removeMyPhoto, setMyPhoto } from '@/lib/accounts/photo';
import { setEmailOnRequests, setMyName } from '@/lib/accounts/self';
import { getPhotoStorage } from '@/lib/photos/storage';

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

/** Mi cuenta › Tu foto: pone la foto que se acaba de subir. En "Ver como" no guarda (lo frena runAction). */
export async function setMyPhotoAction(photoId: string): Promise<ActionResult<{ url: string }>> {
  const r = await runAction((actor) => setMyPhoto(db, actor, getPhotoStorage(), { photoId }));
  if (r.ok) revalidatePath('/panel', 'layout'); // la foto sale en el menú, en "Más", en Usuarios y en los avisos
  return r;
}

/** Mi cuenta › Quitar foto. En "Ver como" no guarda (lo frena runAction). */
export async function removeMyPhotoAction(): Promise<ActionResult> {
  const r = await runAction(async (actor) => {
    await removeMyPhoto(db, actor, getPhotoStorage());
    return undefined;
  });
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}
