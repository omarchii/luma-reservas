'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { bool, int, obj, versionOrNull } from '@/lib/action-input';
import { runAction, runReadAction, type ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { listGallery, saveGallerySlot, type GallerySlotSaved, type GallerySlotView } from '@/lib/gallery/service';
import { assertCan } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';

export async function saveGallerySlotAction(slot: number, input: unknown, expectedVersion: number | null, force: boolean): Promise<ActionResult<GallerySlotSaved>> {
  const r = await runAction((actor) => saveGallerySlot(db, actor, int(slot), obj(input), { expectedVersion: versionOrNull(expectedVersion), force: bool(force) }));
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}

export async function getGallerySlotAction(slot: number): Promise<ActionResult<GallerySlotView>> {
  return runReadAction(async (actor) => {
    assertCan(actor, 'galeria.editar');
    const n = int(slot);
    const found = (await listGallery(db, getPhotoStorage())).find((s) => s.slot === n);
    if (!found) throw new UserFacingError('Revisa los datos.');
    return found;
  });
}
