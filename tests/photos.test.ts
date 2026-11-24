import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { photo } from '@/db/schema';
import { BAD_CROP, centerCrop, normalizeCrop, processOriginal, processPhoto, scaleCrop } from '@/lib/photos/process';
import { assertPhotoExists, photoViews, recropPhoto, storePhoto, uploadPhoto } from '@/lib/photos/service';
import { assertReadable, MAX_STORED_BYTES, diskPhotoPath, diskStorage, memoryStorage, storageFromEnv } from '@/lib/photos/storage';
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
    const rows = await db.select().from(photo);
    expect(rows).toHaveLength(1);
    const originalKey = rows[0].originalKey!;
    expect(originalKey).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-or\.webp$/);
    // La original lleva su propio uuid: no se adivina desde la url publicada de la foto.
    expect(originalKey.startsWith(r.id)).toBe(false);
    expect([...storage.files.keys()].sort()).toEqual([`${r.id}-lg.webp`, `${r.id}-sm.webp`, originalKey].sort());
    expect(r.url).toBe(`memoria://${r.id}-sm.webp`);
    expect(r.original).toBe(`memoria://${originalKey}`);
    const views = await photoViews(db, storage, [r.id]);
    expect(views.get(r.id)).toMatchObject({ small: `memoria://${r.id}-sm.webp`, large: `memoria://${r.id}-lg.webp`, original: `memoria://${originalKey}`, width: 1200, height: 1600 });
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

describe('la original', () => {
  it('se guarda enderezada, en WebP y sin datos de la cámara ni ubicación', async () => {
    const storage = memoryStorage();
    // Acostada (1600x1200) con orientación 6 y datos de cámara y GPS: se ve parada (1200x1600).
    const conDatos = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#b2665a' } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .withExifMerge({ IFD0: { Make: 'Camara', Model: 'Modelo X' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '21/1 9/1 0/1' } })
      .toBuffer();
    expect((await sharp(conDatos).metadata()).exif).toBeDefined();
    const p = await storePhoto(db, storage, conDatos, 'equipo', 'center', null);
    const [row] = await db.select().from(photo).where(eq(photo.id, p.id));
    const or = storage.files.get(row.originalKey!)!;
    const meta = await sharp(or).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 1200, height: 1600 });
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    expect(or.includes(Buffer.from('Modelo X'))).toBe(false);
  });

  it('una foto de 5000 px queda en 4096 como máximo', async () => {
    const out = await processOriginal(await jpeg(5000, 3000));
    expect(await sharp(out).metadata()).toMatchObject({ format: 'webp', width: 4096, height: 2458 });
  });

  it('una foto chica no se agranda', async () => {
    expect(await sharp(await processOriginal(await jpeg(1200, 1600))).metadata()).toMatchObject({ width: 1200, height: 1600 });
  });

  it('si no se puede crear la fila, borra los archivos que ya subió (la original incluida)', async () => {
    const storage = memoryStorage();
    // Una persona que no existe: la llave foránea hace fallar el insert.
    await expect(storePhoto(db, storage, await jpeg(1200, 1600), 'equipo', 'center', '3f2b8c1e-9a4d-4c2b-8e7f-1a2b3c4d5e6f')).rejects.toThrow();
    expect(storage.files.size).toBe(0);
    expect(await db.select().from(photo)).toHaveLength(0);
  });

  it('keepOriginal: false no la guarda', async () => {
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await jpeg(1200, 1600), 'equipo', 'center', null, { keepOriginal: false });
    expect(storage.files.size).toBe(2);
    expect(p.original).toBeNull();
    const [row] = await db.select().from(photo);
    expect(row.originalKey).toBeNull();
  });
});

describe('el recorte guardado (para abrir Acomodar donde estaba)', () => {
  it('al subir guarda el recorte que se usó, en píxeles de la original', async () => {
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await jpeg(1200, 1600), 'equipo', { x: 100.4, y: 49.6, width: 900, height: 1200 }, null);
    expect(p.crop).toEqual({ x: 100, y: 50, width: 900, height: 1200 });
    const [row] = await db.select().from(photo).where(eq(photo.id, p.id));
    expect(row.crop).toEqual({ x: 100, y: 50, width: 900, height: 1200 });
    expect((await photoViews(db, storage, [p.id])).get(p.id)?.crop).toEqual({ x: 100, y: 50, width: 900, height: 1200 });
  });

  it('si la original se redujo a 4096 px, el recorte se escala a ella', async () => {
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await jpeg(3000, 5000), 'equipo', { x: 500, y: 1000, width: 2400, height: 3200 }, null);
    const or = await sharp(storage.files.get(p.original!.replace('memoria://', ''))!).metadata();
    expect(or).toMatchObject({ width: 2458, height: 4096 });
    expect(p.crop).toEqual({ x: 410, y: 819, width: 1966, height: 2621 });
  });

  it('sin original no se guarda recorte (abre centrada)', async () => {
    const p = await storePhoto(db, memoryStorage(), await jpeg(1200, 1600), 'equipo', 'center', null, { keepOriginal: false });
    expect(p.crop).toBeNull();
  });

  it('al acomodar guarda el recorte nuevo sobre la original', async () => {
    const duena = await makeMember(db);
    const storage = memoryStorage();
    const antes = await storePhoto(db, storage, await jpeg(1800, 1600), 'equipo', 'center', duena.id);
    expect(antes.crop).toEqual({ x: 300, y: 0, width: 1200, height: 1600 });
    const r = await recropPhoto(db, duena, storage, { photoId: antes.id, crop: { x: 0, y: 0, width: 900, height: 1200 } });
    expect(r.crop).toEqual({ x: 0, y: 0, width: 900, height: 1200 });
    expect((await photoViews(db, storage, [r.id])).get(r.id)?.crop).toEqual({ x: 0, y: 0, width: 900, height: 1200 });
  });

  it('scaleCrop redondea y no se sale de la foto', () => {
    expect(scaleCrop({ x: 10, y: 10, width: 100, height: 100 }, { width: 200, height: 200 }, { width: 200, height: 200 })).toEqual({ x: 10, y: 10, width: 100, height: 100 });
    expect(scaleCrop({ x: 1000, y: 0, width: 1001, height: 2000 }, { width: 2001, height: 2000 }, { width: 1000, height: 1000 })).toEqual({ x: 500, y: 0, width: 500, height: 1000 });
  });
});

describe('recropPhoto (acomodar)', () => {
  it('crea una foto nueva con otro recorte y la misma original', async () => {
    const duena = await makeMember(db);
    const storage = memoryStorage();
    const antes = await storePhoto(db, storage, await jpeg(1800, 1600), 'equipo', 'center', duena.id);
    const r = await recropPhoto(db, duena, storage, { photoId: antes.id, crop: { x: 0, y: 0, width: 900, height: 1200 } });
    expect(r.id).not.toBe(antes.id);
    expect(antes.original).not.toBeNull();
    expect(r).toMatchObject({ url: `memoria://${r.id}-sm.webp`, large: `memoria://${r.id}-lg.webp`, original: antes.original });
    const rows = await db.select().from(photo);
    expect(rows).toHaveLength(2);
    const nueva = rows.find((x) => x.id === r.id)!;
    const vieja = rows.find((x) => x.id === antes.id)!;
    expect(nueva).toMatchObject({ originalKey: vieja.originalKey, purpose: 'equipo', createdBy: duena.id, width: 900, height: 1200 });
    expect(vieja).toMatchObject({ width: 1200, height: 1600 });
    // La de antes sigue igual y no se crea otra original.
    expect(storage.files.has(`${antes.id}-lg.webp`)).toBe(true);
    expect(storage.files.size).toBe(5);
    expect(await sharp(storage.files.get(`${r.id}-lg.webp`)!).metadata()).toMatchObject({ width: 900, height: 1200 });
    // Se puede volver a acomodar la nueva, desde la misma original.
    const otra = await recropPhoto(db, duena, storage, { photoId: r.id, crop: { x: 600, y: 0, width: 1200, height: 1600 } });
    expect(otra.original).toBe(antes.original);
  });

  it('sin original (fotos de antes) recorta la versión grande', async () => {
    const duena = await makeMember(db);
    const storage = memoryStorage();
    const antes = await storePhoto(db, storage, await jpeg(1800, 2400), 'equipo', 'center', null, { keepOriginal: false });
    // La grande mide 1536x2048: el recorte se mide sobre ella.
    const r = await recropPhoto(db, duena, storage, { photoId: antes.id, crop: { x: 300, y: 400, width: 900, height: 1200 } });
    expect(r.original).toBeNull();
    const [nueva] = await db.select().from(photo).where(eq(photo.id, r.id));
    expect(nueva).toMatchObject({ originalKey: null, width: 900, height: 1200 });
    const views = await photoViews(db, storage, [r.id]);
    expect(views.get(r.id)?.original).toBeNull();
  });

  it('sin permiso para ese uso, no deja', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const recepcion = await makeMember(db, { role: 'recepcion' });
    const storage = memoryStorage();
    const galeria = await storePhoto(db, storage, await jpeg(1200, 1600), 'galeria_vertical', 'center', duena.id);
    const equipo = await storePhoto(db, storage, await jpeg(1200, 1600), 'equipo', 'center', duena.id);
    const crop = { x: 0, y: 0, width: 1200, height: 1600 };
    await expect(recropPhoto(db, coach, storage, { photoId: galeria.id, crop })).rejects.toThrow('No tienes permiso');
    await expect(recropPhoto(db, recepcion, storage, { photoId: equipo.id, crop })).rejects.toThrow('No tienes permiso');
    expect(await db.select().from(photo)).toHaveLength(2);
  });

  it('una coach (solo propone su perfil) no acomoda ninguna foto de equipo, ni la suya', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    const otra = await makeMember(db, { role: 'coach' });
    expect(coach.permissions.has('perfil.proponer')).toBe(true);
    const storage = memoryStorage();
    const suya = await uploadPhoto(db, coach, storage, { data: await jpeg(1200, 1600), purpose: 'equipo', crop: 'center' });
    const deOtra = await uploadPhoto(db, otra, storage, { data: await jpeg(1200, 1600), purpose: 'equipo', crop: 'center' });
    const crop = { x: 0, y: 0, width: 1200, height: 1600 };
    await expect(recropPhoto(db, coach, storage, { photoId: suya.id, crop })).rejects.toThrow('No tienes permiso');
    await expect(recropPhoto(db, coach, storage, { photoId: deOtra.id, crop })).rejects.toThrow('No tienes permiso');
    expect(await db.select().from(photo)).toHaveLength(2);
  });

  it('si la foto de origen se borra mientras se acomoda, da "ya no está" y no deja archivos sueltos', async () => {
    const duena = await makeMember(db);
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await jpeg(1200, 1600), 'equipo', 'center', null);
    const before = [...storage.files.keys()].sort();
    const read = storage.get;
    // La limpieza la borra justo después de leer la original.
    storage.get = async (key) => {
      const data = await read(key);
      await db.delete(photo).where(eq(photo.id, p.id));
      return data;
    };
    await expect(recropPhoto(db, duena, storage, { photoId: p.id, crop: { x: 0, y: 0, width: 1200, height: 1600 } })).rejects.toThrow('ya no está');
    expect([...storage.files.keys()].sort()).toEqual(before);
    expect(await db.select().from(photo)).toHaveLength(0);
  });

  it('un recorte inválido da BAD_CROP', async () => {
    const duena = await makeMember(db);
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await jpeg(1200, 1600), 'equipo', 'center', null);
    for (const crop of [null, 'center', { x: 'a' }, { x: 0, y: 0, width: -1, height: 10 }]) {
      await expect(recropPhoto(db, duena, storage, { photoId: p.id, crop })).rejects.toThrow(BAD_CROP);
    }
  });

  it('respeta la forma y el tamaño mínimo', async () => {
    const duena = await makeMember(db);
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await jpeg(1200, 1600), 'equipo', 'center', null);
    await expect(recropPhoto(db, duena, storage, { photoId: p.id, crop: { x: 0, y: 0, width: 1000, height: 1000 } })).rejects.toThrow('forma correcta');
    await expect(recropPhoto(db, duena, storage, { photoId: p.id, crop: { x: 0, y: 0, width: 300, height: 400 } })).rejects.toThrow('muy chica');
  });

  it('una foto que no existe, un id raro o un archivo perdido da "ya no está"', async () => {
    const duena = await makeMember(db);
    const storage = memoryStorage();
    const crop = { x: 0, y: 0, width: 1200, height: 1600 };
    await expect(recropPhoto(db, duena, storage, { photoId: 'no-soy-uuid', crop })).rejects.toThrow('ya no está');
    await expect(recropPhoto(db, duena, storage, { photoId: '3f2b8c1e-9a4d-4c2b-8e7f-1a2b3c4d5e6f', crop })).rejects.toThrow('ya no está');
    const p = await storePhoto(db, storage, await jpeg(1200, 1600), 'equipo', 'center', null);
    storage.files.delete(p.original!.replace('memoria://', ''));
    await expect(recropPhoto(db, duena, storage, { photoId: p.id, crop })).rejects.toThrow('ya no está');
  });
});

describe('memoryStorage', () => {
  it('get devuelve lo guardado o null', async () => {
    const s = memoryStorage();
    await s.put('a.webp', Buffer.from('hola'), 'image/webp');
    expect((await s.get('a.webp'))?.toString()).toBe('hola');
    expect(await s.get('b.webp')).toBeNull();
    await s.delete('a.webp');
    expect(await s.get('a.webp')).toBeNull();
  });

  it('en disco, get devuelve lo guardado o null', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'luma-fotos-'));
    try {
      const s = diskStorage(dir);
      await s.put('a.webp', Buffer.from('hola'), 'image/webp');
      expect((await s.get('a.webp'))?.toString()).toBe('hola');
      expect(await s.get('b.webp')).toBeNull();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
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
    expect(diskPhotoPath([`${id}-or.webp`], dir)).toBe(path.join(dir, `${id}-or.webp`));
    expect(diskPhotoPath([`${id}-cel.webp`], dir)).toBe(path.join(dir, `${id}-cel.webp`));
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

describe('tope al leer del almacén', () => {
  it('no lee archivos más grandes que el tope', () => {
    expect(() => assertReadable(MAX_STORED_BYTES + 1, 'x-or.webp')).toThrow(/x-or\.webp/);
    expect(() => assertReadable(MAX_STORED_BYTES, 'x-or.webp')).not.toThrow();
    expect(() => assertReadable(undefined, 'x-or.webp')).not.toThrow();
  });
});
