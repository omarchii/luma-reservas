import path from 'node:path';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { photo } from '@/db/schema';
import { centerCrop, normalizeCrop, processPhoto } from '@/lib/photos/process';
import { assertPhotoExists, photoViews, uploadPhoto } from '@/lib/photos/service';
import { diskPhotoPath, memoryStorage, storageFromEnv } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

function jpeg(width: number, height: number, orientation?: number) {
  const img = sharp({ create: { width, height, channels: 3, background: '#b2665a' } }).jpeg();
  return (orientation ? img.withMetadata({ orientation }) : img).toBuffer();
}

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('normalizeCrop y centerCrop', () => {
  it('redondea y no se sale de la foto', () => {
    expect(normalizeCrop({ x: -3.4, y: 10.6, width: 900.2, height: 1200.7 }, 900, 1300, 3 / 4)).toEqual({ x: 0, y: 11, width: 900, height: 1201 });
  });
  it('rechaza un recorte que empieza fuera de la foto', () => {
    expect(() => normalizeCrop({ x: 1000, y: 0, width: 600, height: 800 }, 1000, 1400, 3 / 4)).toThrow('Vuelve a acomodar la foto');
  });
  it('rechaza la forma equivocada', () => {
    expect(() => normalizeCrop({ x: 0, y: 0, width: 900, height: 900 }, 1000, 1000, 3 / 4)).toThrow('El recorte no tiene la forma correcta');
  });
  it('centerCrop toma el centro con la forma pedida', () => {
    expect(centerCrop(2048, 3072, 3 / 4)).toEqual({ x: 0, y: 171, width: 2048, height: 2731 });
    expect(centerCrop(2560, 1704, 1)).toEqual({ x: 428, y: 0, width: 1704, height: 1704 });
  });
});

describe('processPhoto', () => {
  it('saca versión grande y chica en WebP sin datos de la cámara', async () => {
    const out = await processPhoto(await jpeg(2400, 3200), 'retrato', { x: 0, y: 0, width: 2400, height: 3200 });
    const lg = await sharp(out.large).metadata();
    const sm = await sharp(out.small).metadata();
    expect(lg).toMatchObject({ format: 'webp', width: 1536, height: 2048 });
    expect(sm).toMatchObject({ format: 'webp', width: 720, height: 960 });
    expect(lg.exif).toBeUndefined();
    expect(sm.exif).toBeUndefined();
    expect(out).toMatchObject({ width: 1536, height: 2048 });
  });

  it('endereza fotos giradas por el celular antes de recortar', async () => {
    // Guardada acostada (1600x1200) con orientación 6: se ve parada (1200x1600).
    const out = await processPhoto(await jpeg(1600, 1200, 6), 'retrato', { x: 0, y: 0, width: 1200, height: 1600 });
    expect(out).toMatchObject({ width: 1200, height: 1600 });
  });

  it('acepta "center" para recortar al centro', async () => {
    const out = await processPhoto(await jpeg(2560, 1704), 'cuadrada', 'center');
    expect(out.width).toBe(out.height);
  });

  it('rechaza archivos que no son foto', async () => {
    await expect(processPhoto(Buffer.from('hola, no soy foto'), 'retrato', 'center')).rejects.toThrow('no es una foto que podamos abrir');
  });

  it('rechaza recortes muy chicos', async () => {
    await expect(processPhoto(await jpeg(1200, 1600), 'retrato', { x: 0, y: 0, width: 300, height: 400 })).rejects.toThrow('muy chica');
  });

  it('rechaza fotos con demasiados píxeles', async () => {
    const png = await sharp({ create: { width: 8000, height: 8000, channels: 3, background: '#b2665a' } }).png().toBuffer();
    await expect(processPhoto(png, 'cuadrada', 'center')).rejects.toThrow('demasiado grande');
  });

  it('rechaza archivos de más de 15 MB', async () => {
    await expect(processPhoto(Buffer.alloc(15 * 1024 * 1024 + 1), 'retrato', 'center')).rejects.toThrow('pesa más de 15 MB');
  });
});

describe('uploadPhoto', () => {
  it('guarda las dos versiones y la fila', async () => {
    const duena = await makeMember(db);
    const storage = memoryStorage();
    const r = await uploadPhoto(db, duena, storage, { data: await jpeg(1200, 1600), purpose: 'equipo', crop: { x: 0, y: 0, width: 1200, height: 1600 } });
    expect([...storage.files.keys()].sort()).toEqual([`${r.id}-lg.webp`, `${r.id}-sm.webp`]);
    expect(r.url).toBe(`memoria://${r.id}-sm.webp`);
    expect(await db.select().from(photo)).toHaveLength(1);
    const views = await photoViews(db, storage, [r.id]);
    expect(views.get(r.id)).toMatchObject({ small: `memoria://${r.id}-sm.webp`, large: `memoria://${r.id}-lg.webp`, width: 1200, height: 1600 });
  });

  it('la coach puede subir foto de equipo, pero no de galería', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    const storage = memoryStorage();
    const crop = { x: 0, y: 0, width: 1200, height: 1600 };
    await expect(uploadPhoto(db, coach, storage, { data: await jpeg(1200, 1600), purpose: 'equipo', crop })).resolves.toBeTruthy();
    await expect(uploadPhoto(db, coach, storage, { data: await jpeg(1200, 1600), purpose: 'galeria_vertical', crop })).rejects.toThrow('No tienes permiso');
  });

  it('recepción no puede subir fotos', async () => {
    const r = await makeMember(db, { role: 'recepcion' });
    await expect(uploadPhoto(db, r, memoryStorage(), { data: await jpeg(1200, 1600), purpose: 'equipo', crop: 'center' })).rejects.toThrow('No tienes permiso');
  });

  it('rechaza un recorte con datos raros', async () => {
    const duena = await makeMember(db);
    await expect(uploadPhoto(db, duena, memoryStorage(), { data: await jpeg(1200, 1600), purpose: 'equipo', crop: { x: 'a' } })).rejects.toThrow('Vuelve a acomodar la foto');
  });
});

describe('fotos con id raro', () => {
  it('un id que no es uuid se trata como foto que ya no está', async () => {
    await expect(assertPhotoExists(db, 'no-soy-uuid')).rejects.toThrow('ya no está');
    expect((await photoViews(db, memoryStorage(), ['no-soy-uuid'])).size).toBe(0);
  });
});

describe('storageFromEnv', () => {
  it('rechaza un PHOTO_STORAGE desconocido', () => {
    expect(() => storageFromEnv({ PHOTO_STORAGE: 's3' })).toThrow('PHOTO_STORAGE no válido');
  });
  it('en producción exige elegir almacén', () => {
    expect(() => storageFromEnv({ NODE_ENV: 'production' })).toThrow('Falta PHOTO_STORAGE');
  });
  it('en producción no acepta disco local salvo que se pida a propósito', () => {
    expect(() => storageFromEnv({ NODE_ENV: 'production', PHOTO_STORAGE: 'local' })).toThrow('PHOTO_STORAGE=local no se permite en producción');
    expect(() => storageFromEnv({ NODE_ENV: 'production', PHOTO_STORAGE: 'local', PHOTO_ALLOW_LOCAL_IN_PRODUCTION: 'true' })).toThrow('no se permite');
    expect(storageFromEnv({ NODE_ENV: 'production', PHOTO_STORAGE: 'local', PHOTO_ALLOW_LOCAL_IN_PRODUCTION: '1' }).url('a.webp')).toBe('/fotos/a.webp');
    expect(storageFromEnv({ NODE_ENV: 'development', PHOTO_STORAGE: 'local' }).url('a.webp')).toBe('/fotos/a.webp');
  });
  it('R2 con todas sus variables crea el almacén sin tocar la red', () => {
    const s = storageFromEnv({ PHOTO_STORAGE: 'r2', R2_ACCOUNT_ID: 'a', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's', R2_BUCKET: 'b', R2_PUBLIC_URL: 'https://fotos.example.com/' });
    expect(s.url('x.webp')).toBe('https://fotos.example.com/x.webp');
  });
  it('R2 exige sus variables', () => {
    expect(() => storageFromEnv({ PHOTO_STORAGE: 'r2' })).toThrow('Faltan variables de R2');
  });
});

describe('diskPhotoPath', () => {
  const dir = path.resolve('/tmp/fotos-prueba');
  const id = '3f2b8c1e-9a4d-4c2b-8e7f-1a2b3c4d5e6f';

  it('acepta solo nombres como los que crea el servidor', () => {
    expect(diskPhotoPath([`${id}-sm.webp`], dir)).toBe(path.join(dir, `${id}-sm.webp`));
    expect(diskPhotoPath([`${id}-lg.webp`], dir)).toBe(path.join(dir, `${id}-lg.webp`));
  });
  it('rechaza subcarpetas, saltos hacia arriba y nombres raros', () => {
    for (const key of [
      ['..', `${id}-sm.webp`],
      ['sub', `${id}-sm.webp`],
      [`../${id}-sm.webp`],
      [`${id}-xl.webp`],
      [`${id.toUpperCase()}-sm.webp`],
      [`${id}-sm.webp.png`],
      ['------------------------------------sm.webp'],
      [],
    ]) {
      expect(diskPhotoPath(key, dir)).toBeNull();
    }
  });
});
