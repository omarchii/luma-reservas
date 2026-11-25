import { readFileSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, inject, it } from 'vitest';
import type { Db } from '@/db';
import { user } from '@/db/schema';
import { createTestDb, makeMember } from './helpers/db';
import { syncCatalog } from '@/lib/permissions/service';

describe('base de prueba', () => {
  it('sale de la base preparada una sola vez (tests/helpers/global-setup.ts), no de migrar otra vez', () => {
    expect(inject('baseLista')).toMatch(/\.tar$/);
  });

  it('trae todas las migraciones de drizzle/', async () => {
    const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf-8')) as { entries: unknown[] };
    const db = await createTestDb();
    const done = await db.execute<{ n: number }>(sql`select count(*)::int as n from drizzle.__drizzle_migrations`);
    expect(done.rows[0].n).toBe(journal.entries.length);
  });

  it('cada una es independiente: lo de una no aparece en otra', async () => {
    const a = await createTestDb();
    await syncCatalog(a);
    await makeMember(a, { name: 'Ximena' });
    const b = await createTestDb();
    expect(await a.select().from(user)).toHaveLength(1);
    expect(await b.select().from(user)).toHaveLength(0);
  });
});

describe('cierre de las bases de prueba', () => {
  const cerrada = (db: Db) => (db as unknown as { $client: PGlite }).$client.closed;
  let deUnaPrueba: Db;
  let compartida: Db;
  beforeAll(async () => {
    compartida = await createTestDb({ compartida: true });
  });

  it('abre una', async () => {
    deUnaPrueba = await createTestDb();
    expect(cerrada(deUnaPrueba)).toBe(false);
  });

  it('al terminar la prueba se cierra sola (si no, la CI se queda sin memoria); la compartida, no', () => {
    expect(cerrada(deUnaPrueba)).toBe(true);
    expect(cerrada(compartida)).toBe(false);
  });
});
