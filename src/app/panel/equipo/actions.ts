'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { bool, int, obj, str } from '@/lib/action-input';
import { runAction, runReadAction, type ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { assertCan } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { conLaWeb } from '@/lib/publish/con-la-web';
import { estaPublicada } from '@/lib/publish/service';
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

/*
 * Esconder, quitar o volver a enseñar a alguien cambia lo que la web enseña (su lugar en Equipo y su nombre en el horario):
 * piden reconstruirla después de responder (`conLaWeb`), como guardar un paquete (decidido por el usuario el 2026-12-08;
 * M-3 de la revisión de calidad de la 2.7). Solo si sale en lo publicado: si no, la web no cambia (M-5 de la revisión
 * de coach-web). Su ficha (foto, texto) sigue esperando a «Publicar». Si no se puede leer lo publicado, ya se guardó:
 * se pide de todos modos (reconstruir de más no cuesta; N-2 de la re-revisión).
 */
async function conLaWebSiSale<T>(r: ActionResult<T>, id: string): Promise<ActionResult<T>> {
  const sale =
    r.ok &&
    (await estaPublicada(db, id).catch((err: unknown) => {
      console.error('[equipo] no se pudo saber si sale en la página; se pide reconstruir', err);
      return true;
    }));
  return conLaWeb(r, () => sale);
}

export async function setTeamVisibleAction(id: string, visible: boolean): Promise<ActionResult<{ version: number }>> {
  const r = await runAction((actor) => setTeamMemberVisible(db, actor, str(id), bool(visible)));
  if (r.ok) refresh(id);
  return conLaWebSiSale(r, id);
}

/** "Quitar del equipo": al momento, sin diálogo; la pantalla ofrece Deshacer (restoreTeamMemberAction). */
export async function removeTeamMemberAction(id: string, expectedVersion: number): Promise<ActionResult<{ id: string; name: string }>> {
  const r = await runAction((actor) => removeTeamMember(db, actor, str(id), { expectedVersion: int(expectedVersion) }));
  if (r.ok) refresh(r.data.id);
  return conLaWebSiSale(r, id);
}

export async function restoreTeamMemberAction(id: string): Promise<ActionResult<{ version: number }>> {
  const r = await runAction((actor) => restoreTeamMember(db, actor, str(id)));
  if (r.ok) refresh(id);
  return conLaWebSiSale(r, id);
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
