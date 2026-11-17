import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { user } from '@/db/schema';
import { toRoleKey, type RoleKey } from '@/lib/permissions/catalog';
import { getUserPermissions, type Actor } from '@/lib/permissions/service';

export type Member = Actor & { email: string; role: RoleKey | null };

/**
 * Arma a la persona desde la base, sin confiar en lo que guarde la sesión.
 * Devuelve null si no existe o su cuenta está desactivada.
 */
export async function loadMember(db: Db, userId: string): Promise<Member | null> {
  const [row] = await db
    .select({ id: user.id, name: user.name, email: user.email, role: user.role, active: user.active })
    .from(user)
    .where(eq(user.id, userId));
  if (!row || !row.active) return null;
  const permissions = await getUserPermissions(db, row.id);
  return { id: row.id, name: row.name, email: row.email, role: toRoleKey(row.role), permissions };
}
