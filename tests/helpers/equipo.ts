import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { comoEquipo, type Equipo } from '@/lib/equipo/acceso';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';
import { syncCatalog } from '@/lib/permissions/service';
import type { PuestoDeSiempre } from '@/lib/puestos/nombres';
import { makeMember } from './db';

/** Una persona del equipo con la plantilla de su rol (o los permisos dados); con `coachId`, ligada a esa ficha. */
export async function makeEquipo(db: Db, role: PuestoDeSiempre, opts: { coachId?: string; permissions?: PermissionKey[] } = {}): Promise<Equipo> {
  await syncCatalog(db); // la tabla `permission` va vacía en la base de prueba y `user_permission` la exige (2.ª revisión)
  const m = await makeMember(db, { role, permissions: opts.permissions ?? [...DEFAULT_ROLE_TEMPLATES[role]] });
  if (opts.coachId) await db.update(teamMember).set({ userId: m.id }).where(eq(teamMember.id, opts.coachId));
  return comoEquipo(db, { ...m, role });
}
