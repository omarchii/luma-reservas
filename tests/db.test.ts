import { sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { closeDb, createDb, pgConfig } from '@/db';
import { createTestDb } from './helpers/db';

describe('base de datos', () => {
  it('aplica las migraciones y crea las tablas', async () => {
    const db = await createTestDb();
    const result = await db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
    );
    const tables = result.rows.map((r) => r.table_name);
    expect(tables).toEqual(
      expect.arrayContaining(['user', 'session', 'account', 'verification', 'permission', 'role_template', 'user_permission', 'audit_log']),
    );
  });
});

describe('base compartida', () => {
  const env = process.env as Record<string, string | undefined>;
  const original = { url: env.DATABASE_URL, node: env.NODE_ENV };
  const restore = (key: 'DATABASE_URL' | 'NODE_ENV', value: string | undefined) => {
    if (value === undefined) delete env[key];
    else env[key] = value;
  };
  afterEach(() => {
    restore('DATABASE_URL', original.url);
    restore('NODE_ENV', original.node);
  });

  it('closeDb(db) cierra la instancia y la siguiente consulta abre una nueva', async () => {
    process.env.DATABASE_URL = 'pglite:memory';
    const { db, closeDb } = await import('@/db');
    await db.execute(sql`select 1`);
    await closeDb(db);
    await expect(db.execute(sql`select 1`)).resolves.toBeDefined();
    await closeDb();
    await expect(closeDb()).resolves.toBeUndefined();
  });

  it('exige DATABASE_URL en producción', async () => {
    const { databaseUrl } = await import('@/db');
    delete env.DATABASE_URL;
    env.NODE_ENV = 'production';
    expect(() => databaseUrl()).toThrow('Falta DATABASE_URL en producción');
  });
});

describe('pgConfig', () => {
  it('pool de tamaño fijo y SSL solo si se pide', () => {
    expect(pgConfig('postgres://u:p@postgres.railway.internal:5432/railway', {})).toEqual({ connectionString: 'postgres://u:p@postgres.railway.internal:5432/railway', max: 10, idleTimeoutMillis: 300_000, keepAlive: true });
    expect(pgConfig('postgres://u:p@x.proxy.rlwy.net:123/railway', { DATABASE_SSL: '1' })).toMatchObject({ ssl: { rejectUnauthorized: false } });
  });
});

describe('createDb con servidor', () => {
  it('el pool escucha errores para no tumbar el proceso si Postgres cierra una conexión inactiva', async () => {
    const db = createDb('postgres://u:p@localhost:5432/x');
    expect((db as unknown as { $client: Pool }).$client.listenerCount('error')).toBeGreaterThanOrEqual(1);
    await closeDb(db);
  });
});
