'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { bool, int, obj, str } from '@/lib/action-input';
import { runAction, runReadAction, type ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { assertCan } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { approveProfileChange, rejectProfileChange, undoApproval, type ReviewOpts } from '@/lib/team/requests';
import type { TeamInputOutput } from '@/lib/team/schemas';
import {
  createTeamMember,
  getTeamMember,
  removeTeamMember,
  reorderTeam,
  restoreTeamMember,
  setTeamMemberVisible,
  updateTeamMember,
  type TeamMemberView,
} from '@/lib/team/service';

// El layout de /panel lleva el número de solicitudes pendientes: se revalida entero.
function refresh(id?: string) {
  revalidatePath('/panel', 'layout');
  if (id) revalidatePath(`/panel/equipo/${id}`);
}

export async function createTeamMemberAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const r = await runAction((actor) => createTeamMember(db, actor, obj(input)));
  if (r.ok) refresh();
  return r;
}

export async function updateTeamMemberAction(id: string, input: unknown, expectedVersion: number, force: boolean): Promise<ActionResult<{ version: number; value: TeamInputOutput }>> {
  const r = await runAction((actor) => updateTeamMember(db, actor, str(id), obj(input), { expectedVersion: int(expectedVersion), force: bool(force) }));
  if (r.ok) refresh(id);
  return r;
}

export async function getTeamMemberAction(id: string): Promise<ActionResult<TeamMemberView>> {
  return runReadAction(async (actor) => {
    assertCan(actor, 'equipo.editar');
    const m = await getTeamMember(db, getPhotoStorage(), str(id));
    if (!m) throw new UserFacingError('No encontramos a esa persona del equipo.');
    return m;
  });
}

export async function setTeamVisibleAction(id: string, visible: boolean): Promise<ActionResult<{ version: number }>> {
  const r = await runAction((actor) => setTeamMemberVisible(db, actor, str(id), bool(visible)));
  if (r.ok) refresh(id);
  return r;
}

/** "Quitar del equipo": al momento, sin diálogo; la pantalla ofrece Deshacer (restoreTeamMemberAction). */
export async function removeTeamMemberAction(id: string, expectedVersion: number): Promise<ActionResult<{ id: string; name: string }>> {
  const r = await runAction((actor) => removeTeamMember(db, actor, str(id), { expectedVersion: int(expectedVersion) }));
  if (r.ok) refresh(r.data.id);
  return r;
}

export async function restoreTeamMemberAction(id: string): Promise<ActionResult<{ version: number }>> {
  const r = await runAction((actor) => restoreTeamMember(db, actor, str(id)));
  if (r.ok) refresh(id);
  return r;
}

/** `ids` viene del navegador: reorderTeam revisa que sea la lista completa. */
export async function reorderTeamAction(ids: unknown): Promise<ActionResult<void>> {
  const r = await runAction((actor) => reorderTeam(db, actor, ids));
  if (r.ok) refresh();
  return r;
}

/** `review` es lo que vio quien revisa (ReviewOpts); el servicio lo revisa con zod. */
export async function approveRequestAction(id: string, adjustments: unknown, review: ReviewOpts): Promise<ActionResult<void>> {
  const r = await runAction((actor) => approveProfileChange(db, actor, str(id), adjustments == null ? {} : obj(adjustments), review));
  if (r.ok) refresh();
  return r;
}

export async function rejectRequestAction(id: string, reason: string, review: ReviewOpts): Promise<ActionResult<void>> {
  const r = await runAction((actor) => rejectProfileChange(db, actor, str(id), typeof reason === 'string' ? reason : '', review));
  if (r.ok) refresh();
  return r;
}

export async function undoApprovalAction(id: string): Promise<ActionResult<void>> {
  const r = await runAction((actor) => undoApproval(db, actor, str(id)));
  if (r.ok) refresh();
  return r;
}
