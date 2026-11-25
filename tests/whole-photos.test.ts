import { readFileSync } from 'node:fs';
import { asc, eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, gallerySlot, photo, publication, setting } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { SEED_GALLERY, SEED_SETTINGS } from '@/lib/content/seed-data';
import { makeWholePhotos } from '@/lib/content/whole-photos';
import { listGallery, saveGallerySlot } from '@/lib/gallery/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { diffSite } from '@/lib/publish/diff';
import { publicSiteFor } from '@/lib/publish/public';
import { ensureStartupPublication, refreshStartupPublication } from '@/lib/publish/startup';
import { buildPublicSite, type SiteSnapshot } from '@/lib/publish/site';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
let img: Buffer;
let read: string[];
const readImage = async (file: string) => {
  read.push(file);
  return img;
};
const published = async () => (await db.select().from(publication).orderBy(asc(publication.numero)))[0].snapshot as SiteSnapshot;

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
  img ??= await sharp({ create: { width: 2560, height: 1704, channels: 3, background: '#b2665a' } }).jpeg().toBuffer();
  read = [];
  await ensureStartupPublication(db);
});

/** Una foto como las de antes de 0015: recortada, sin `focus`. */
async function oldPhoto(slot: number, opts: { original: boolean; by?: string }) {
  const p = await storePhoto(db, storage, img, slot <= 3 ? 'galeria_cuadrada' : 'equipo', 'center', opts.by ?? null, { keepOriginal: opts.original });
  await db.update(photo).set({ purpose: slot <= 3 ? (slot === 1 ? 'galeria_vertical' : 'galeria_cuadrada') : `lugar_${slot}` }).where(eq(photo.id, p.id));
  await db.insert(gallerySlot).values({ slot, photoId: p.id, alt: `Foto ${slot}` });
  return p;
}

describe('makeWholePhotos', () => {
  it('cambia las de la página por la foto entera, también en lo publicado, sin dejar cambios por publicar', async () => {
    await oldPhoto(4, { original: true });
    await oldPhoto(2, { original: false });
    await refreshStartupPublication(db);
    const done = await makeWholePhotos(db, storage, readImage);
    expect(done).toEqual(['«Galería, arriba» de Inicio: entera, desde la web.', '«Nuestra filosofía» de Inicio: entera, desde su original.']);
    // Solo la que no guardaba su original se trae de la web.
    expect(read).toEqual([SEED_GALLERY.find((g) => g.slot === 2)!.photoFile]);
    const g = await listGallery(db, storage);
    for (const slot of [2, 4]) {
      const s = g.find((x) => x.slot === slot)!;
      expect([s.photo!.width, s.photo!.height, s.photo!.focus, s.photo!.original !== null, s.version, s.alt]).toEqual([slot === 4 ? 2560 : 2048, slot === 4 ? 1704 : 1363, { x: 50, y: 50 }, true, 2, `Foto ${slot}`]);
    }
    expect(diffSite(await published(), await buildPublicSite(db))).toEqual([]);
    const site = (await publicSiteFor(db, storage, 'http://x', null))!;
    expect(site.fotos.find((f) => f.slot === 4)!.photo).toMatchObject({ width: 2560, height: 1704, smallWidth: 1280, foco: { x: 50, y: 50 } });
    expect((await db.select().from(auditLog).where(eq(auditLog.action, 'contenido.foto_entera'))).length).toBe(2);
    // La segunda vez no hay nada que hacer.
    expect(await makeWholePhotos(db, storage, readImage)).toEqual([]);
  });

  it('un cambio sin publicar sigue sin publicarse, y una foto propia sin original no se cambia por la de la web', async () => {
    const duena = await makeMember(db);
    await oldPhoto(5, { original: true });
    await refreshStartupPublication(db);
    const otra = await storePhoto(db, storage, img, 'lugar_5', 'center', duena.id);
    await db.update(photo).set({ focus: null }).where(eq(photo.id, otra.id));
    await saveGallerySlot(db, duena, 5, { photoId: otra.id, alt: 'Nueva' }, { expectedVersion: 1 });
    const antes = await published();
    const propia = await oldPhoto(3, { original: false, by: duena.id });
    const done = await makeWholePhotos(db, storage, readImage);
    expect(done).toEqual(['«Galería, abajo» de Inicio: se queda como está (no guardó su original).', '«Nuestras clases» de Inicio: entera, desde su original.']);
    expect(read).toEqual([]);
    expect(await published()).toEqual(antes);
    expect((await db.select().from(gallerySlot).where(eq(gallerySlot.slot, 3)))[0].photoId).toBe(propia.id);
  });
});

describe('migración 0015', () => {
  it('separa la dirección de lo publicado, igual que lo guardado', async () => {
    const vieja = { direccion: 'Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, CP 77535', enlaceMapa: SEED_SETTINGS.direccion.enlaceMapa };
    const snap = await published();
    await db.update(publication).set({ snapshot: { ...snap, estudio: { ...snap.estudio, direccion: vieja } } });
    await db.update(setting).set({ value: vieja }).where(eq(setting.key, 'direccion'));
    const update = readFileSync('drizzle/0015_marcos-fijos.sql', 'utf8').split('--> statement-breakpoint')[1];
    await db.execute(sql.raw(update));
    expect((await published()).estudio.direccion).toEqual(SEED_SETTINGS.direccion);
    expect(diffSite(await published(), await buildPublicSite(db))).toEqual([]);
    // Correrla otra vez no cambia nada.
    await db.execute(sql.raw(update));
    expect((await published()).estudio.direccion).toEqual(SEED_SETTINGS.direccion);
  });
});
