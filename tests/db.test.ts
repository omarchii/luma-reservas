import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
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
    const env = process.env as Record<string, string | undefined>;
    const saved = { url: env.DATABASE_URL, node: env.NODE_ENV };
    delete env.DATABASE_URL;
    env.NODE_ENV = 'production';
    try {
      expect(() => databaseUrl()).toThrow('Falta DATABASE_URL en producción');
    } finally {
      env.DATABASE_URL = saved.url;
      env.NODE_ENV = saved.node;
    }
  });
});
