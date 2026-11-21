import { randomUUID } from 'node:crypto';
import { createDb, type Db } from '@/db';
import { runMigrations } from '@/db/migrate';
import { user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import type { Actor } from '@/lib/permissions/service';

/** Base nueva en memoria, con todas las migraciones aplicadas. */
export async function createTestDb(): Promise<Db> {
  const db = createDb('pglite:memory');
  await runMigrations(db, 'pglite:memory');
  return db;
}

/** Inserta una persona activa con los permisos indicados (o los de la plantilla de su rol). */
export async function makeMember(
  db: Db,
  opts: { name?: string; role?: RoleKey; permissions?: PermissionKey[]; active?: boolean; support?: boolean } = {},
): Promise<Actor> {
  const id = randomUUID();
  const role = opts.role ?? 'duena';
  const name = opts.name ?? `Persona ${id.slice(0, 4)}`;
  const permissions = opts.permissions ?? [...DEFAULT_ROLE_TEMPLATES[role]];
  await db.insert(user).values({ id, name, email: `${id}@prueba.mx`, role, active: opts.active ?? true, emailVerified: true, support: opts.support ?? false });
  if (permissions.length) await db.insert(userPermission).values(permissions.map((k) => ({ userId: id, permissionKey: k })));
  return { id, name, permissions: new Set(permissions) };
}
