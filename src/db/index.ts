import { PGlite } from '@electric-sql/pglite';
import { Pool } from 'pg';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzleLite } from 'drizzle-orm/pglite';
import { contarConsulta, registrarPool } from '@/lib/tiempos';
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

/**
 * Conexión a Postgres: pool de 10 (una sola instancia en Railway). Una conexión sin uso se queda
 * 5 minutos; por omisión serían 10 segundos y casi cada pantalla volvería a conectarse. SSL solo con DATABASE_SSL=1 (la URL pública).
 * `rejectUnauthorized: false` porque el proxy público de Railway usa un certificado propio; solo se usa
 * para la carga inicial desde la computadora (la app usa la URL interna).
 */
export function pgConfig(url: string, env: Record<string, string | undefined> = process.env) {
  return { connectionString: url, max: 10, idleTimeoutMillis: 5 * 60_000, keepAlive: true, ...(env.DATABASE_SSL === '1' && { ssl: { rejectUnauthorized: false } }) };
}

/** `pglite:memory` = en memoria · `pglite:./carpeta` = archivo local · `postgres://…` = servidor. */
export function createDb(url: string): Db {
  if (isPglite(url)) {
    const dir = url.slice('pglite:'.length);
    const client = dir === 'memory' ? new PGlite() : new PGlite(dir);
    return drizzleLite({ client, schema }) as unknown as Db;
  }
  const pool = new Pool(pgConfig(url));
  // Sin este listener, un reinicio de Postgres con conexiones inactivas tumba todo el proceso.
  pool.on('error', (err) => console.error('[db] conexión inactiva cerrada por el servidor:', err.message));
  // Registro temporal de tiempos (src/lib/tiempos.ts): cuenta las consultas de la petición en curso y deja ver el pool.
  const query = pool.query.bind(pool) as (...a: unknown[]) => unknown;
  (pool as unknown as { query: unknown }).query = (...a: unknown[]) => {
    contarConsulta();
    return query(...a);
  };
  registrarPool(pool);
  return drizzlePg({ client: pool, schema });
}

export function databaseUrl(env: Record<string, string | undefined> = process.env) {
  const url = env.DATABASE_URL;
  if (url) return url;
  if (env.NODE_ENV === 'production') throw new Error('Falta DATABASE_URL en producción');
  return 'pglite:./.pglite';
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
    return typeof value === 'function' && prop !== 'constructor' ? value.bind(real) : value;
  },
  has: (_target, prop) => Reflect.has(getDb(), prop),
  getPrototypeOf: () => Reflect.getPrototypeOf(getDb()),
});

export async function closeDb(target?: Db) {
  const cached = globalForDb.__lumaDb;
  const resolved = !target || target === db ? cached : target;
  if (!resolved) return;
  if (resolved === cached) globalForDb.__lumaDb = undefined;
  // El cast es necesario: `Db` está tipado como node-postgres, pero el cliente real puede ser PGlite.
  const client = (resolved as unknown as { $client: { close?: () => Promise<void>; end?: () => Promise<void> } }).$client;
  await (client.close?.() ?? client.end?.());
}
