import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, inject } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';
import type { Actor } from '@/lib/permissions/service';
import { esPuestoDeSiempre } from '@/lib/puestos/nombres';

let base: Promise<Blob> | undefined;
const abiertas: PGlite[] = [];

// Cada base ocupa mucha memoria: al terminar la prueba se cierran las suyas.
afterEach(async () => {
  await Promise.all(abiertas.splice(0).map((c) => c.close()));
});

/**
 * Base nueva en memoria, con todas las migraciones aplicadas: copia de la que prepara global-setup.ts.
 * Se cierra al terminar la prueba; con `compartida` (la de un beforeAll) dura todo el archivo.
 */
export async function createTestDb(opts: { compartida?: boolean } = {}): Promise<Db> {
  base ??= readFile(inject('baseLista')).then((b) => new Blob([new Uint8Array(b)]));
  const client = await PGlite.create({ loadDataDir: await base });
  if (!opts.compartida) abiertas.push(client);
  return drizzle({ client, schema }) as unknown as Db;
}

/**
 * Inserta una persona activa con los permisos indicados (o los de la plantilla de fábrica de su puesto; un agregado, sin
 * nada). `role: null` es una cuenta sin puesto: solo para probar «sin puesto, sin permisos» (la app nunca crea una así).
 */
export async function makeMember(
  db: Db,
  opts: { name?: string; role?: string | null; permissions?: PermissionKey[]; active?: boolean; support?: boolean } = {},
): Promise<Actor> {
  const id = randomUUID();
  const role = opts.role === undefined ? 'duena' : opts.role;
  const name = opts.name ?? `Persona ${id.slice(0, 4)}`;
  const permissions = opts.permissions ?? (esPuestoDeSiempre(role) ? [...DEFAULT_ROLE_TEMPLATES[role]] : []);
  await db.insert(user).values({ id, name, email: `${id}@prueba.mx`, role, active: opts.active ?? true, emailVerified: true, support: opts.support ?? false });
  if (permissions.length) await db.insert(userPermission).values(permissions.map((k) => ({ userId: id, permissionKey: k })));
  return { id, name, permissions: new Set(permissions) };
}
