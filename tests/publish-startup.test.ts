import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { publication } from '@/db/schema';
import { importWebPhotos } from '@/lib/content/import-photos';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import { memoryStorage } from '@/lib/photos/storage';
import { diffSite } from '@/lib/publish/diff';
import { buildPublicSite, type SiteSnapshot } from '@/lib/publish/site';
import { ensureStartupPublication, refreshStartupPublication } from '@/lib/publish/startup';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

async function only() {
  const rows = await db.select().from(publication);
  expect(rows).toHaveLength(1);
  return rows[0];
}

describe('publicación de arranque', () => {
  it('al sembrar se crea la número 1, lista, con lo que hoy muestra la web', async () => {
    await seedContent(db);
    const p = await only();
    expect(p).toMatchObject({ status: 'lista', requestedBy: null });
    expect(p.finishedAt).not.toBeNull();
    expect(diffSite(p.snapshot as SiteSnapshot, await buildPublicSite(db))).toEqual([]);
  });

  it('sembrar otra vez no crea otra', async () => {
    await seedContent(db);
    await seedContent(db);
    await only();
  });

  it('las fotos que se traen de la web no cuentan como cambios', async () => {
    await seedContent(db);
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#ddd' } }).jpeg().toBuffer();
    await importWebPhotos(db, memoryStorage(), async () => img);
    const p = await only();
    const snap = p.snapshot as SiteSnapshot;
    expect(snap.equipo.every((m) => m.photo)).toBe(true);
    expect(diffSite(snap, await buildPublicSite(db))).toEqual([]);
  });

  it('cuando ya publicó una dueña, la copia de arranque no se toca', async () => {
    await seedContent(db);
    const duena = await makeMember(db);
    await db.insert(publication).values({ status: 'lista', snapshot: {}, requestedBy: duena.id });
    expect(await refreshStartupPublication(db)).toBe(false);
  });

  it('el refresh sigue funcionando si la primera publicación de la dueña falló', async () => {
    await ensureStartupPublication(db);
    const owner = await makeMember(db);
    await db.insert(publication).values({ status: 'fallo', snapshot: {}, requestedBy: owner.id, finishedAt: new Date() });
    expect(await refreshStartupPublication(db)).toBe(true);
  });

  it('el refresh no toca nada si ya hay una publicación lista de una persona', async () => {
    await ensureStartupPublication(db);
    const owner = await makeMember(db);
    await db.insert(publication).values({ status: 'lista', snapshot: {}, requestedBy: owner.id, finishedAt: new Date() });
    expect(await refreshStartupPublication(db)).toBe(false);
  });

  it('el refresh no toca nada mientras una persona está publicando', async () => {
    await ensureStartupPublication(db);
    const owner = await makeMember(db);
    await db.insert(publication).values({ status: 'publicando', snapshot: {}, requestedBy: owner.id });
    expect(await refreshStartupPublication(db)).toBe(false);
  });
});
