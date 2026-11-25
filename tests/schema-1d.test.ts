import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { gallerySlot, photo, teamMember } from '@/db/schema';
import { readState, writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';

let db: Db;
beforeAll(async () => {
  db = await createTestDb({ compartida: true });
});

const colType = async (table: string, column: string) => {
  const r = await db.execute(sql`select data_type from information_schema.columns where table_name = ${table} and column_name = ${column}`);
  return (r.rows[0] as { data_type: string } | undefined)?.data_type;
};

describe('migración de 1D', () => {
  it('las fechas de Better Auth guardan zona horaria', async () => {
    for (const [t, c] of [['user', 'created_at'], ['session', 'expires_at'], ['account', 'updated_at'], ['verification', 'expires_at']]) {
      expect(await colType(t, c), `${t}.${c}`).toBe('timestamp with time zone');
    }
  });

  it('existen las tablas nuevas y sus columnas', async () => {
    expect(await colType('rate_limit', 'last_request')).toBe('bigint');
    expect(await colType('system_state', 'value')).toBe('jsonb');
    expect(await colType('audit_log', 'fields')).toBe('ARRAY');
    expect(await colType('publication', 'run_started_at')).toBe('timestamp with time zone');
  });

  it('CHECK rechaza valores que el código no usa', async () => {
    await expect(db.insert(teamMember).values({ name: 'X', role: 'Y', kind: 'otra', sortOrder: 99 })).rejects.toThrow();
    await expect(db.insert(gallerySlot).values({ slot: 14 })).rejects.toThrow();
    await expect(db.insert(photo).values({ id: randomUUID(), smallKey: 'a', largeKey: 'b', width: 1, height: 1, purpose: 'otra' })).rejects.toThrow();
  });

  it('índices nuevos', async () => {
    const r = await db.execute(sql`select indexname from pg_indexes where indexname in ('notification_user_created_idx', 'pcr_member_idx')`);
    expect(r.rows.map((x) => (x as { indexname: string }).indexname).sort()).toEqual(['notification_user_created_idx', 'pcr_member_idx']);
  });

  it('system_state guarda y reemplaza', async () => {
    expect(await readState(db, 'limpieza.ultima')).toBeNull();
    await writeState(db, 'limpieza.ultima', '2026-11-18T00:00:00.000Z');
    await writeState(db, 'limpieza.ultima', '2026-11-19T00:00:00.000Z');
    expect(await readState<string>(db, 'limpieza.ultima')).toBe('2026-11-19T00:00:00.000Z');
  });
});
