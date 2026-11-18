'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { str } from '@/lib/action-input';
import { runAction, type ActionResult } from '@/lib/action-result';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getPublisher } from '@/lib/publish/providers';
import { applyUndo, revertChange, type UndoPayload } from '@/lib/publish/revert';
import { getPublishView, startPublication } from '@/lib/publish/service';
import type { PublishView } from '@/lib/publish/view-types';

export async function publishAction(): Promise<ActionResult<PublishView>> {
  const r = await runAction(async (actor) => {
    await startPublication(db, actor, getPublisher());
    return getPublishView(db, actor, getPhotoStorage());
  });
  revalidatePath('/panel', 'layout');
  return r;
}

export async function revertChangeAction(id: string, fingerprint: string): Promise<ActionResult<{ view: PublishView; undo: UndoPayload; message: string }>> {
  const r = await runAction(async (actor) => {
    const { undo, message } = await revertChange(db, actor, getPhotoStorage(), str(id), str(fingerprint));
    return { undo, message, view: await getPublishView(db, actor, getPhotoStorage()) };
  });
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}

export async function undoRevertAction(payload: unknown): Promise<ActionResult<PublishView>> {
  const r = await runAction(async (actor) => {
    await applyUndo(db, actor, getPhotoStorage(), payload);
    return getPublishView(db, actor, getPhotoStorage());
  });
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}
