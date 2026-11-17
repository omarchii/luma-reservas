import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/db';
import { auth } from '@/lib/auth';
import { loadMember, type Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';

export type { Member };

/** Persona con sesión válida y cuenta activa. Nombre, rol y permisos se leen de la base en cada petición. */
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  return loadMember(db, s.user.id);
});

export async function requireMember(): Promise<Member> {
  const m = await getCurrentMember();
  if (!m) redirect('/entrar');
  return m;
}

export function can(member: Member, key: PermissionKey) {
  return member.permissions.has(key);
}
