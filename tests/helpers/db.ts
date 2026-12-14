import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, inject } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { puesto, roleTemplate, user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';
import { getRoleTemplate, type Actor } from '@/lib/permissions/service';
import { esPuestoDeSiempre, normalizarNombre } from '@/lib/puestos/nombres';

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
 * Inserta una persona activa con los permisos indicados o, si no, los de su puesto: la plantilla de fábrica en los
 * tres de siempre (así no hace falta `syncCatalog`) y la guardada en uno agregado. `role` es la clave de uno de la
 * tabla, `'duena'` si no se dice. Toda cuenta lleva puesto (`user_con_puesto`, 2026-12-13): solo Soporte puede ir con
 * `role: null`, como la que la 0024 encontró así.
 */
export async function makeMember(
  db: Db,
  opts: { name?: string; permissions?: PermissionKey[]; active?: boolean } & ({ role?: string; support?: boolean } | { role: null; support: true }) = {},
): Promise<Actor> {
  const id = randomUUID();
  const role = opts.role === undefined ? 'duena' : opts.role;
  const name = opts.name ?? `Persona ${id.slice(0, 4)}`;
  const permissions =
    opts.permissions ??
    (role === null ? [] : esPuestoDeSiempre(role) ? [...DEFAULT_ROLE_TEMPLATES[role]] : await getRoleTemplate(db, role));
  await db.insert(user).values({ id, name, email: `${id}@prueba.mx`, role, active: opts.active ?? true, emailVerified: true, support: opts.support ?? false });
  if (permissions.length) await db.insert(userPermission).values(permissions.map((k) => ({ userId: id, permissionKey: k })));
  return { id, name, permissions: new Set(permissions) };
}

/**
 * Un puesto agregado, como lo deja «Crear el puesto»: clave «p_» y 10 letras, su nombre para comparar y con qué
 * empieza. Con permisos, llamar después de `syncCatalog` (la plantilla apunta a `permission`). Devuelve su clave.
 */
export async function makePuesto(db: Db, opts: { nombre: string; permisos?: PermissionKey[]; creadoAt?: Date }): Promise<string> {
  const clave = `p_${randomUUID().replace(/-/g, '').slice(0, 10)}`;
  await db.insert(puesto).values({ clave, nombre: opts.nombre, nombreComparar: normalizarNombre(opts.nombre), creadoAt: opts.creadoAt ?? new Date() });
  if (opts.permisos?.length) await db.insert(roleTemplate).values(opts.permisos.map((permissionKey) => ({ role: clave, permissionKey })));
  return clave;
}
