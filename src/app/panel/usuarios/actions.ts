'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { runAction, type ActionResult } from '@/lib/action-result';
import { createMember, resendInvite, setMemberActive, updateMember, type MemberInput } from '@/lib/accounts/service';
import { UserFacingError } from '@/lib/errors';
import { sendInvite } from '@/lib/invite';
import type { RoleKey } from '@/lib/permissions/catalog';
import { setUserPermission } from '@/lib/permissions/service';

const BAD_DATA = 'Revisa los datos.';

function refresh(id?: string) {
  revalidatePath('/panel', 'layout'); // el armazón (menú, saludo) depende de los permisos
  revalidatePath('/panel/usuarios');
  if (id) revalidatePath(`/panel/usuarios/${id}`);
}

// Las server actions reciben datos que no son de fiar: se revisa el tipo antes de usarlos.
function str(v: unknown): string {
  if (typeof v !== 'string' || !v) throw new UserFacingError(BAD_DATA);
  return v;
}
function bool(v: unknown): boolean {
  if (typeof v !== 'boolean') throw new UserFacingError(BAD_DATA);
  return v;
}
function obj(v: unknown): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new UserFacingError(BAD_DATA);
  return v as Record<string, unknown>;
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
