'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { str } from '@/lib/action-input';
import { runAction, runReadAction, type ActionResult } from '@/lib/action-result';
import { formatWhen } from '@/lib/dates';
import { getPhotoStorage } from '@/lib/photos/storage';
import { listPublications } from '@/lib/publish/history';
import { getPublisher } from '@/lib/publish/providers';
import { applyUndo, revertChange, type UndoPayload } from '@/lib/publish/revert';
import { getPublishView, startPublication } from '@/lib/publish/service';
import type { PublicationRow, PublishView } from '@/lib/publish/view-types';
import { can } from '@/lib/session';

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

const HISTORY_SIZE = 8;

/** Lo que se ha publicado, de la más nueva a la más vieja (debajo de "Tu página está al día"). Solo lee. */
export async function historyAction(): Promise<ActionResult<PublicationRow[]>> {
  return runReadAction(async (viewer) => {
    if (!can(viewer, 'web.publicar')) return [];
    const now = new Date();
    const rows = await listPublications(db, HISTORY_SIZE);
    return rows.map((r) => ({ numero: r.numero, status: r.status as PublicationRow['status'], when: formatWhen(r.finishedAt ?? r.startedAt, now), byName: r.byName, startup: r.startup, cambios: r.cambios }));
  });
}
