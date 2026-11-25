import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, gallerySlot, publication, teamMember } from '@/db/schema';
import { importWebPhotos } from '@/lib/content/import-photos';
import { seedContent } from '@/lib/content/seed';
import { listGallery } from '@/lib/gallery/service';
import { storePhoto } from '@/lib/photos/service';
import { diffSite } from '@/lib/publish/diff';
import { addPlaceToPublished, ensureStartupPublication } from '@/lib/publish/startup';
import { buildPublicSite, type SiteSnapshot } from '@/lib/publish/site';
import { makeMember } from './helpers/db';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { listTeam } from '@/lib/team/service';
import { createTestDb } from './helpers/db';

let db: Db;
let img: Buffer;
let read: string[];
const readImage = async (file: string) => {
  read.push(file);
  return img;
};

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
  img ??= await sharp({ create: { width: 1920, height: 2560, channels: 3, background: '#b2665a' } }).jpeg().toBuffer();
  read = [];
});

async function importAudits() {
  return db.select().from(auditLog).where(eq(auditLog.action, 'contenido.importar_foto'));
}

describe('importWebPhotos', () => {
  it('pone las fotos de la web en el equipo y la galería, con bitácora', async () => {
    const storage = memoryStorage();
    const done = await importWebPhotos(db, storage, readImage);
    expect(done).toHaveLength(21);
    expect(done[0]).toBe('Foto de Ximena lista.');
    expect(done.at(-1)).toBe('Foto «El estudio» de Contacto lista.');
    // 21 fotos por 3 versiones (chica, grande y original).
    expect(storage.files.size).toBe(63);
    expect(read).toContain('instructoras/angelina.webp');

    const team = await listTeam(db, storage);
    expect(team.every((t) => t.photo && t.version === 2)).toBe(true);
    // Las fotos traídas de la web guardan su original: así se pueden acomodar.
    expect(team.every((t) => t.photo?.original)).toBe(true);
    const g = await listGallery(db, storage);
    expect(g).toHaveLength(13);
    expect(g.every((s) => s.photo && s.version === 1)).toBe(true);
    const at = (slot: number) => g.find((s) => s.slot === slot)!;
    expect(at(2).alt).toBe('Grupo de alumnas en el estudio LÜMA Pilates');
    const vertical = at(1).photo;
    // Van enteras y al centro, como en la página.
    expect(vertical && vertical.width / vertical.height).toBeCloseTo(3 / 4, 2);
    expect(g.every((s) => s.photo?.focus?.x === 50 && s.photo.focus.y === 50)).toBe(true);

    const audits = await importAudits();
    expect(audits).toHaveLength(21);
    expect(audits.every((a) => a.actorId === null)).toBe(true);
    expect(audits.map((a) => a.summary)).toContain('Trajo la foto de Gaby desde la web');
    expect(audits.map((a) => a.summary)).toContain('Trajo la foto «Galería, arriba» de Inicio desde la web');
  });

  it('no toca fichas con foto o ya cambiadas, respeta la descripción de un espacio y la segunda vez no hace nada', async () => {
    const storage = memoryStorage();
    const own = await storePhoto(db, storage, img, 'equipo', 'center', null);
    // Ximena ya tiene su foto; a Gaby la dueña le quitó la foto a propósito (su ficha ya cambió).
    await db.update(teamMember).set({ photoId: own.id }).where(eq(teamMember.name, 'Ximena'));
    await db.update(teamMember).set({ version: 3 }).where(eq(teamMember.name, 'Gaby'));
    // El espacio 2 existe con su propio texto pero se quedó sin foto.
    await db.insert(gallerySlot).values({ slot: 2, photoId: null, alt: 'Mi texto', version: 4 });
    const before = storage.files.size;

    const done = await importWebPhotos(db, storage, readImage);
    expect(done).toHaveLength(19);
    expect(done).not.toContain('Foto de Ximena lista.');
    expect(done).not.toContain('Foto de Gaby lista.');
    expect(read).not.toContain('instructoras/ximena.webp');
    expect(read).not.toContain('instructoras/gaby.webp');

    const team = await listTeam(db, storage);
    expect(team.find((t) => t.name === 'Ximena')).toMatchObject({ photoId: own.id, version: 1 });
    expect(team.find((t) => t.name === 'Gaby')).toMatchObject({ photoId: null, version: 3 });
    const [slot2] = await db.select().from(gallerySlot).where(eq(gallerySlot.slot, 2));
    expect(slot2).toMatchObject({ alt: 'Mi texto', version: 5 });
    expect(slot2.photoId).not.toBeNull();
    expect(storage.files.size).toBe(before + 57);

    read = [];
    const filesAfter = storage.files.size;
    expect(await importWebPhotos(db, storage, readImage)).toEqual([]);
    expect(read).toEqual([]);
    expect(storage.files.size).toBe(filesAfter);
    expect(await importAudits()).toHaveLength(19);
  });

  it('con algo ya publicado, los lugares nuevos no salen como cambios por publicar', async () => {
    const storage = memoryStorage();
    const duena = await makeMember(db);
    await importWebPhotos(db, storage, readImage);
    // Como en producción: una publicación de persona que solo conoce los 3 de siempre, y sin los demás lugares.
    const site = await buildPublicSite(db);
    await db.delete(publication);
    await db.insert(publication).values({ status: 'lista', requestedBy: duena.id, snapshot: { ...site, galeria: site.galeria.filter((g) => g.slot <= 3) }, finishedAt: new Date() });
    for (let slot = 4; slot <= 13; slot++) await db.delete(gallerySlot).where(eq(gallerySlot.slot, slot));
    const published = async () => (await db.select().from(publication))[0].snapshot as SiteSnapshot;
    // Antes de traerlas, tampoco salen cambios: son lugares sin foto que lo publicado no conoce.
    expect(diffSite(await published(), await buildPublicSite(db))).toEqual([]);

    expect(await importWebPhotos(db, storage, readImage)).toHaveLength(10);
    expect((await published()).galeria).toHaveLength(13);
    expect(diffSite(await published(), await buildPublicSite(db))).toEqual([]);
    // Nunca pisa un lugar que ya estaba publicado.
    expect(await addPlaceToPublished(db, 7)).toBe(false);
    expect(await addPlaceToPublished(db, 1)).toBe(false);
  });

  it('sin ninguna publicación, no hay a qué agregarlas', async () => {
    expect(await addPlaceToPublished(db, 7)).toBe(false);
    expect(await ensureStartupPublication(db)).toBe(false);
  });
});
