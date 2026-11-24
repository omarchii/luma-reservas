import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { photo } from '@/db/schema';
import { GALLERY_SLOTS } from '@/lib/gallery/slots';
import { centerCrop, mobileCropFor } from '@/lib/photos/frame';
import { photoSpec, recropPhoto, storePhoto, uploadPhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { deletePhotoIfUnused } from '@/lib/maintenance/cleanup';
import { createTestDb, makeMember } from './helpers/db';

const jpeg = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#b2665a' } }).jpeg().toBuffer();

describe('mobileCropFor', () => {
  const src = { width: 2560, height: 1704 };
  it('con la foto entera y al centro da lo que la página ya recortaba', () => {
    for (const s of GALLERY_SLOTS) {
      if (!s.mobile) continue;
      const c = centerCrop(src.width, src.height, s.aspect);
      const m = mobileCropFor(c, src, s.aspect, s.mobile);
      const cover = centerCrop(src.width, src.height, s.mobile);
      for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(m[k] - cover[k]), `${s.slot} ${k}`).toBeLessThanOrEqual(1);
    }
  });

  it('sigue el centro y el acercamiento, sin salirse de la foto', () => {
    const m = mobileCropFor({ x: 1600, y: 0, width: 960, height: 420 }, src, 16 / 7, 16 / 10);
    expect(m.width / m.height).toBeCloseTo(16 / 10, 1);
    expect(m.x + m.width).toBeLessThanOrEqual(src.width);
    expect(m.y).toBeGreaterThanOrEqual(0);
    expect(m.x).toBeGreaterThan(1000);
  });

  it('no la deja más chica de lo debido aunque se acerque mucho', () => {
    expect(mobileCropFor({ x: 0, y: 0, width: 400, height: 800 }, { width: 1920, height: 2560 }, 1 / 2, 2 / 5).width).toBeGreaterThanOrEqual(480);
  });
});

describe('fotos de los lugares de la página', () => {
  let db: Db;
  const storage = memoryStorage();
  beforeEach(async () => {
    db = await createTestDb();
    await syncCatalog(db);
  });

  it('todas las fotos que hoy usa la web pasan sus mínimos', () => {
    for (const s of GALLERY_SLOTS) {
      const size = [1, 3, 11, 13].includes(s.slot) ? [1920, 2560] : [2560, 1704];
      expect(centerCrop(size[0], size[1], s.aspect).width, String(s.slot)).toBeGreaterThanOrEqual(s.minWidth);
    }
  });

  it('guarda la de computadora y la del celular, y la de todo lo ancho más grande', async () => {
    const p = await storePhoto(db, storage, await jpeg(3000, 2000), 'lugar_7', 'center', null);
    expect(p.width).toBe(2560);
    expect(p.width / p.height).toBeCloseTo(16 / 7, 2);
    const cel = await sharp(storage.files.get(`${p.id}-cel.webp`)!).metadata();
    expect(cel.width / cel.height).toBeCloseTo(16 / 10, 2);
    expect(cel.width).toBe(1280);
    expect(p.mobile).toMatchObject({ auto: true });
    // Los que tienen la misma forma no llevan versión de celular.
    expect((await storePhoto(db, storage, await jpeg(1500, 2000), 'lugar_5', 'center', null)).mobile).toBeNull();
  });

  it('el celular se puede mover aparte, y al acomodar se conserva o vuelve a ajustarse sola', async () => {
    const duena = await makeMember(db);
    const crop = { x: 0, y: 0, width: 2400, height: 1050 };
    const up = await uploadPhoto(db, duena, storage, { data: await jpeg(2400, 1600), purpose: 'lugar_9', crop, mobileCrop: { x: 800, y: 0, width: 1600, height: 1000 } });
    expect(up.mobile).toMatchObject({ auto: false, crop: { x: 800, y: 0, width: 1600, height: 1000 } });
    const again = await recropPhoto(db, duena, storage, { photoId: up.id, crop });
    expect(again.mobile).toMatchObject({ auto: true });
    await expect(recropPhoto(db, duena, storage, { photoId: up.id, crop, mobileCrop: { x: 0, y: 0, width: 1000, height: 1000 } })).rejects.toThrow('forma correcta');
    await expect(recropPhoto(db, duena, storage, { photoId: up.id, crop, mobileCrop: 'x' })).rejects.toThrow('Vuelve a acomodar');
  });

  it('una foto chica para su lugar no entra', async () => {
    await expect(storePhoto(db, storage, await jpeg(1400, 900), 'lugar_7', 'center', null)).rejects.toThrow('muy chica');
  });

  it('una foto de la galería de antes se acomoda con la forma de su lugar', async () => {
    const duena = await makeMember(db);
    const vieja = await storePhoto(db, storage, await jpeg(1800, 2400), 'galeria_vertical', 'center', null);
    const r = await recropPhoto(db, duena, storage, { photoId: vieja.id, crop: { x: 300, y: 0, width: 1200, height: 2400 }, purpose: 'lugar_1' });
    const [row] = await db.select().from(photo).where(eq(photo.id, r.id));
    expect(row.purpose).toBe('lugar_1');
    expect(r.mobile).not.toBeNull();
    // Una del equipo no se vuelve de la galería.
    const equipo = await storePhoto(db, storage, await jpeg(1800, 2400), 'equipo', 'center', null);
    const e = await recropPhoto(db, duena, storage, { photoId: equipo.id, crop: { x: 0, y: 0, width: 1800, height: 2400 }, purpose: 'lugar_5' });
    expect((await db.select().from(photo).where(eq(photo.id, e.id)))[0].purpose).toBe('equipo');
  });

  it('al borrarse se va también la del celular', async () => {
    const p = await storePhoto(db, storage, await jpeg(2560, 1704), 'lugar_6', 'center', null);
    expect(storage.files.has(`${p.id}-cel.webp`)).toBe(true);
    expect(await deletePhotoIfUnused(db, storage, p.id)).toBe(true);
    expect([...storage.files.keys()].filter((k) => k.startsWith(p.id))).toEqual([]);
    expect(await deletePhotoIfUnused(db, storage, randomUUID())).toBe(false);
  });

  it('photoSpec: los de todo lo ancho piden la versión grande', () => {
    expect(photoSpec('lugar_12')).toMatchObject({ aspect: 2, large: 2560 });
    expect(photoSpec('lugar_11').large).toBeUndefined();
    expect(photoSpec('equipo')).toEqual({ aspect: 3 / 4 });
  });
});
