import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { puesto, user } from '@/db/schema';
import { getUserPermissions, type Actor } from '@/lib/permissions/service';
import { SOPORTE_NOMBRE } from '@/lib/puestos/nombres';

/**
 * `role`: la clave de su puesto (`user.role`), o null sin puesto. `puestoNombre`: lo que se enseña (el armazón, Cuenta),
 * leído de la tabla: «Soporte» para Soporte; null sin puesto.
 */
export type Member = Actor & { email: string; role: string | null; puestoNombre: string | null };

/**
 * Arma a la persona desde la base, sin confiar en lo que guarde la sesión. Sus permisos, de `getUserPermissions` («sin
 * puesto, sin permisos»). Devuelve null si no existe o su cuenta está desactivada.
 */
export async function loadMember(db: Db, userId: string): Promise<Member | null> {
  const [row] = await db
    .select({ id: user.id, name: user.name, email: user.email, role: user.role, active: user.active, support: user.support, puesto: puesto.nombre })
    .from(user)
    .leftJoin(puesto, eq(puesto.clave, user.role))
    .where(eq(user.id, userId));
  if (!row || !row.active) return null;
  const permissions = await getUserPermissions(db, row.id);
  return { id: row.id, name: row.name, email: row.email, role: row.role, puestoNombre: row.support ? SOPORTE_NOMBRE : (row.puesto ?? null), permissions };
}
