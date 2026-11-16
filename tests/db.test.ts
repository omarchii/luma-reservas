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
