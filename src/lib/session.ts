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
  // headers() primero: marca la página como dinámica antes de tocar Better Auth (así `next build` no la crea).
  const h = await headers();
  const s = await auth.api.getSession({ headers: h });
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
