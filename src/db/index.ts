import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzleLite } from 'drizzle-orm/pglite';
import * as schema from './schema';

/**
 * Tipo único de la base. PGlite y node-postgres comparten el mismo constructor de
 * consultas de Drizzle, así que la base de PGlite se trata con el mismo tipo.
 */
export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type DbOrTx = Db | Tx;

export function isPglite(url: string) {
  return url.startsWith('pglite:');
}

/** `pglite:memory` = en memoria · `pglite:./carpeta` = archivo local · `postgres://…` = servidor. */
export function createDb(url: string): Db {
  if (isPglite(url)) {
    const dir = url.slice('pglite:'.length);
    const client = dir === 'memory' ? new PGlite() : new PGlite(dir);
    return drizzleLite({ client, schema }) as unknown as Db;
  }
  return drizzlePg({ connection: url, schema });
}

export function databaseUrl() {
  return process.env.DATABASE_URL ?? 'pglite:./.pglite';
}

const globalForDb = globalThis as unknown as { __lumaDb?: Db };

/** Base compartida del proceso. Se crea la primera vez que se usa, no al importar el módulo. */
export function getDb(): Db {
  return (globalForDb.__lumaDb ??= createDb(databaseUrl()));
}

export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === 'function' ? value.bind(real) : value;
  },
});

export async function closeDb(target?: Db) {
  const resolved = target ?? globalForDb.__lumaDb;
  if (!resolved) return;
  const client = (resolved as unknown as { $client: { close?: () => Promise<void>; end?: () => Promise<void> } }).$client;
  if (client.close) await client.close();
  else if (client.end) await client.end();
  if (resolved === globalForDb.__lumaDb) globalForDb.__lumaDb = undefined;
}
