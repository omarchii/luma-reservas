import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { photo } from '@/db/schema';
import { GALLERY_SLOTS } from '@/lib/gallery/slots';
import { centerCrop, fitFrame, maxZoomFor, type Crop, type Size } from '@/lib/photos/frame';
import { photoSpec, recropPhoto, storePhoto, uploadPhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { deletePhotoIfUnused } from '@/lib/maintenance/cleanup';
import { createTestDb, makeMember } from './helpers/db';

const jpeg = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#b2665a' } }).jpeg().toBuffer();

/** Lo que enseña la página: la foto llena el marco (object-cover) y se coloca con object-position. */
function shown(region: Crop, focus: { x: number; y: number }, aspect: number): Crop {
  const c = centerCrop(region.width, region.height, aspect);
  return { x: region.x + ((region.width - c.width) * focus.x) / 100, y: region.y + ((region.height - c.height) * focus.y) / 100, width: c.width, height: c.height };
}
const near = (a: Crop, b: Crop, by: number) => {
  for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(a[k] - b[k]), k).toBeLessThanOrEqual(by);
};

describe('fitFrame', () => {
  const horizontal: Size = { width: 2560, height: 1704 };
  const vertical: Size = { width: 1920, height: 2560 };

  it('sin mover ni acercar, va la foto entera y centrada', () => {
    for (const src of [horizontal, vertical]) {
      for (const s of GALLERY_SLOTS) {
        const r = fitFrame(centerCrop(src.width, src.height, s.aspect), src, s.aspect);
        expect(r.region, String(s.slot)).toEqual({ x: 0, y: 0, ...src });
        expect(Math.abs(r.focus.x - 50)).toBeLessThanOrEqual(0.1);
        expect(Math.abs(r.focus.y - 50)).toBeLessThanOrEqual(0.1);
      }
    }
  });

  it('movida: va entera y la página enseña lo que se vio en el marco', () => {
    const crop = { x: 1600, y: 0, width: 852, height: 1704 };
    const r = fitFrame(crop, horizontal, 1 / 2);
    expect(r.region).toEqual({ x: 0, y: 0, ...horizontal });
    expect(r.focus.y).toBe(50);
    near(shown(r.region, r.focus, 1 / 2), crop, 2);
  });

  it('acercada: conserva la forma de la foto, no se sale y enseña lo que se vio en el marco', () => {
    for (const crop of [
      { x: 0, y: 0, width: 1280, height: 560 },
      { x: 1280, y: 1144, width: 1280, height: 560 },
      { x: 700, y: 400, width: 1280, height: 560 },
    ]) {
      const { region, focus } = fitFrame(crop, horizontal, 16 / 7);
      expect(region.width / region.height).toBeCloseTo(horizontal.width / horizontal.height, 2);
      expect(region.x).toBeGreaterThanOrEqual(0);
      expect(region.y).toBeGreaterThanOrEqual(0);
      expect(region.x + region.width).toBeLessThanOrEqual(horizontal.width);
      expect(region.y + region.height).toBeLessThanOrEqual(horizontal.height);
      near(shown(region, focus, 16 / 7), crop, 2);
    }
  });

  it('se acerca hasta donde se sigue viendo nítida', () => {
    expect(maxZoomFor(horizontal, 16 / 7, 1600)).toBeCloseTo(1.6, 5);
    expect(maxZoomFor({ width: 9000, height: 6000 }, 16 / 7, 1600)).toBe(3);
    expect(maxZoomFor({ width: 1200, height: 800 }, 16 / 7, 1600)).toBe(1);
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

  it('los marcos de la galería de Inicio son los de la página', () => {
    const at = (slot: number) => GALLERY_SLOTS.find((s) => s.slot === slot)!.aspect;
    expect(at(1)).toBeCloseTo(544 / 536, 5);
    expect(at(2)).toBeCloseTo(544 / 260, 5);
    expect(at(3)).toBeCloseTo(544 / 260, 5);
  });

  it('guarda la foto entera, sin versión de celular, con lo que debe quedar a la vista', async () => {
    const p = await storePhoto(db, storage, await jpeg(3000, 2000), 'lugar_7', 'center', null);
    expect([p.width, p.height]).toEqual([2560, 1707]);
    expect(p.focus).toEqual({ x: 50, y: 50 });
    expect(storage.files.has(`${p.id}-cel.webp`)).toBe(false);
    const small = await sharp(storage.files.get(`${p.id}-sm.webp`)!).metadata();
    expect([small.width, small.height]).toEqual([1280, 853]);
    const vertical = await storePhoto(db, storage, await jpeg(1500, 2000), 'lugar_6', 'center', null).catch((e: Error) => e.message);
    expect(vertical).toContain('muy chica');
  });

  it('el equipo y Mi cuenta se siguen recortando', async () => {
    const p = await storePhoto(db, storage, await jpeg(3000, 2000), 'equipo', 'center', null);
    expect(p.width / p.height).toBeCloseTo(3 / 4, 2);
    expect(p.focus).toBeNull();
  });

  it('subir movida y volver a acomodar parten siempre de la original', async () => {
    const duena = await makeMember(db);
    const crop = { x: 0, y: 0, width: 2400, height: 1050 };
    const up = await uploadPhoto(db, duena, storage, { data: await jpeg(2400, 1600), purpose: 'lugar_9', crop });
    expect(up.focus).toEqual({ x: 50, y: 0 });
    expect(up.crop).toEqual(crop);
    const again = await recropPhoto(db, duena, storage, { photoId: up.id, crop: { x: 0, y: 550, width: 2400, height: 1050 } });
    expect(again.focus).toEqual({ x: 50, y: 100 });
    expect(again.original).toBe(up.original);
    const [row] = await db.select().from(photo).where(eq(photo.id, again.id));
    expect([row.width, row.height]).toEqual([2400, 1600]);
    expect(row.focus).toEqual({ x: 50, y: 100 });
  });

  it('una foto chica para su lugar no entra', async () => {
    await expect(storePhoto(db, storage, await jpeg(1400, 900), 'lugar_7', 'center', null)).rejects.toThrow('muy chica');
  });

  it('una foto de la galería de antes se acomoda con la forma de su lugar', async () => {
    const duena = await makeMember(db);
    const vieja = await storePhoto(db, storage, await jpeg(1800, 2400), 'galeria_vertical', 'center', null);
    const crop = centerCrop(1800, 2400, 544 / 536);
    const r = await recropPhoto(db, duena, storage, { photoId: vieja.id, crop, purpose: 'lugar_1' });
    const [row] = await db.select().from(photo).where(eq(photo.id, r.id));
    expect(row.purpose).toBe('lugar_1');
    expect(r.focus).not.toBeNull();
    // Una del equipo no se vuelve de la galería.
    const equipo = await storePhoto(db, storage, await jpeg(1800, 2400), 'equipo', 'center', null);
    const e = await recropPhoto(db, duena, storage, { photoId: equipo.id, crop: { x: 0, y: 0, width: 1800, height: 2400 }, purpose: 'lugar_5' });
    expect((await db.select().from(photo).where(eq(photo.id, e.id)))[0].purpose).toBe('equipo');
  });

  it('al borrarse una de antes se va también la del celular', async () => {
    const p = await storePhoto(db, storage, await jpeg(2560, 1704), 'lugar_6', 'center', null);
    const key = `${p.id}-cel.webp`;
    await storage.put(key, Buffer.from('x'), 'image/webp');
    await db.update(photo).set({ mobile: { key, width: 1, height: 1, crop: null, auto: true } }).where(eq(photo.id, p.id));
    expect(await deletePhotoIfUnused(db, storage, p.id)).toBe(true);
    expect([...storage.files.keys()].filter((k) => k.startsWith(p.id))).toEqual([]);
    expect(await deletePhotoIfUnused(db, storage, randomUUID())).toBe(false);
  });

  it('photoSpec: los lugares van enteros y los de todo lo ancho piden la versión grande', () => {
    expect(photoSpec('lugar_12')).toMatchObject({ aspect: 2, whole: true, large: 2560 });
    expect(photoSpec('lugar_11').large).toBeUndefined();
    expect(photoSpec('equipo')).toEqual({ aspect: 3 / 4 });
  });
});
