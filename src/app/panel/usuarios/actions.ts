'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { bool, obj, str, strOrNull } from '@/lib/action-input';
import { runAction, type ActionResult } from '@/lib/action-result';
import { requestEmailChange } from '@/lib/accounts/email-change';
import { createMember, linkTeamMember, resendInvite, setMemberActive, updateMember, type MemberInput } from '@/lib/accounts/service';
import { auth } from '@/lib/auth';
import { sendEmail } from '@/lib/email';
import { sendInvite } from '@/lib/invite';
import type { RoleKey } from '@/lib/permissions/catalog';
import { setUserPermission } from '@/lib/permissions/service';

function refresh(id?: string) {
  revalidatePath('/panel', 'layout'); // el armazón (menú, saludo) depende de los permisos
  revalidatePath('/panel/usuarios');
  if (id) revalidatePath(`/panel/usuarios/${id}`);
}

export async function createMemberAction(input: MemberInput): Promise<ActionResult<{ id: string; inviteSent: boolean }>> {
  const r = await runAction((actor) => createMember(db, actor, obj(input) as MemberInput, { sendInvite }));
  if (r.ok) refresh();
  return r;
}

export async function updateMemberAction(id: string, input: { name: string; role: RoleKey }): Promise<ActionResult<void>> {
  const r = await runAction(async (actor) => {
    const i = obj(input);
    await updateMember(db, actor, str(id), { name: i.name as string, role: i.role as RoleKey });
  });
  if (r.ok) refresh(id);
  return r;
}

export async function setPermissionAction(id: string, key: string, enabled: boolean): Promise<ActionResult<void>> {
  const r = await runAction(async (actor) => {
    await setUserPermission(db, actor, str(id), str(key), bool(enabled));
  });
  if (r.ok) refresh(id);
  return r;
}

export async function setActiveAction(id: string, active: boolean): Promise<ActionResult<void>> {
  const r = await runAction((actor) => setMemberActive(db, actor, str(id), bool(active)));
  if (r.ok) refresh(id);
  return r;
}

export async function resendInviteAction(id: string): Promise<ActionResult<void>> {
  return runAction((actor) => resendInvite(db, actor, str(id), { sendInvite }));
}

export async function changeEmailAction(id: string, email: string): Promise<ActionResult<'invitacion' | 'por_confirmar'>> {
  const r = await runAction((actor) => requestEmailChange(db, actor, str(id), { email }, { auth, send: sendEmail, sendInvite }));
  if (r.ok) refresh(id);
  return r;
}

export async function linkTeamMemberAction(id: string, teamMemberId: string | null): Promise<ActionResult<void>> {
  const r = await runAction((actor) => linkTeamMember(db, actor, str(id), strOrNull(teamMemberId)));
  if (r.ok) {
    refresh(id);
    revalidatePath('/panel/equipo', 'layout'); // "Ligada a la cuenta de…" en la ficha del equipo
  }
  return r;
}
