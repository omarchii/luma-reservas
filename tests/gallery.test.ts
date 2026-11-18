import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog } from '@/db/schema';
import { ConflictError } from '@/lib/errors';
import { GALLERY_SLOTS, listGallery, saveGallerySlot } from '@/lib/gallery/service';
import { storePhoto, type PhotoPurpose } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

async function foto(purpose: PhotoPurpose) {
  const img = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#fff' } }).jpeg().toBuffer();
  return storePhoto(db, storage, img, purpose, 'center', null);
}

describe('galería', () => {
  it('tiene 3 espacios: uno vertical y dos cuadrados', () => {
    expect(GALLERY_SLOTS.map((s) => [s.slot, s.shape])).toEqual([[1, 'retrato'], [2, 'cuadrada'], [3, 'cuadrada']]);
  });

  it('lista los 3 aunque estén vacíos', async () => {
    const g = await listGallery(db, storage);
    expect(g.map((s) => [s.slot, s.photo, s.version])).toEqual([[1, null, null], [2, null, null], [3, null, null]]);
    expect(g[0].alt).toBe('Arcos y diseño interior del estudio LÜMA');
  });

  it('guarda foto y descripción, y avisa si falta la descripción', async () => {
    const duena = await makeMember(db);
    const p = await foto('galeria_cuadrada');
    const r = await saveGallerySlot(db, duena, 2, { photoId: p.id, alt: '' }, { expectedVersion: null });
    expect(r).toEqual({ version: 1, missingAlt: true, value: { photoId: p.id, alt: '' } });
    const r2 = await saveGallerySlot(db, duena, 2, { photoId: p.id, alt: 'Grupo de alumnas en el estudio' }, { expectedVersion: 1 });
    expect(r2).toEqual({ version: 2, missingAlt: false, value: { photoId: p.id, alt: 'Grupo de alumnas en el estudio' } });
    const g = await listGallery(db, storage);
    expect(g[1]).toMatchObject({ slot: 2, alt: 'Grupo de alumnas en el estudio', version: 2 });
    expect(g[1].photo?.small).toBe(`memoria://${p.id}-sm.webp`);
  });

  it('revisa límites, espacio, permiso y versión', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const p = await foto('galeria_vertical');
    await expect(saveGallerySlot(db, duena, 1, { photoId: p.id, alt: 'x'.repeat(121) }, { expectedVersion: null })).rejects.toThrow('hasta 120 letras');
    await expect(saveGallerySlot(db, duena, 4, { photoId: p.id, alt: '' }, { expectedVersion: null })).rejects.toThrow('Revisa los datos.');
    await expect(saveGallerySlot(db, coach, 1, { photoId: p.id, alt: '' }, { expectedVersion: null })).rejects.toThrow('No tienes permiso');
    await saveGallerySlot(db, duena, 1, { photoId: p.id, alt: 'Arcos' }, { expectedVersion: null });
    await expect(saveGallerySlot(db, duena, 1, { photoId: p.id, alt: 'Arcos del estudio' }, { expectedVersion: null })).rejects.toBeInstanceOf(ConflictError);
  });

  it('pide una foto que exista y no confunde mayúsculas con un cambio', async () => {
    const duena = await makeMember(db);
    await expect(saveGallerySlot(db, duena, 1, { photoId: 'no-es-id', alt: '' }, { expectedVersion: null })).rejects.toThrow('Elige una foto.');
    await expect(saveGallerySlot(db, duena, 1, { photoId: randomUUID(), alt: '' }, { expectedVersion: null })).rejects.toThrow('Esa foto ya no está');
    const p = await foto('galeria_vertical');
    await saveGallerySlot(db, duena, 1, { photoId: p.id, alt: 'Arcos' }, { expectedVersion: null });
    // Igual a lo guardado (aunque el id venga en mayúsculas y la versión sea vieja): no cambia nada.
    const r = await saveGallerySlot(db, duena, 1, { photoId: p.id.toUpperCase(), alt: 'Arcos' }, { expectedVersion: null });
    expect(r).toEqual({ version: 1, missingAlt: false, value: { photoId: p.id, alt: 'Arcos' } });
    const logs = await db.select().from(auditLog);
    expect(logs.filter((l) => l.action === 'galeria.guardar')).toHaveLength(1);
  });

  it('solo acepta fotos subidas para ese espacio', async () => {
    const duena = await makeMember(db);
    const vertical = await foto('galeria_vertical');
    const err = await saveGallerySlot(db, duena, 2, { photoId: vertical.id, alt: '' }, { expectedVersion: null }).catch((e) => e);
    expect(err.message).toBe('Esa foto no es para este espacio. Súbela de nuevo desde aquí.');
    expect(err.field).toBe('photoId');
    const deEquipo = await foto('equipo');
    await expect(saveGallerySlot(db, duena, 1, { photoId: deEquipo.id, alt: '' }, { expectedVersion: null })).rejects.toThrow('no es para este espacio');
    expect((await listGallery(db, storage)).map((s) => s.version)).toEqual([null, null, null]);
  });

  it('con "Guardar lo mío" gana aunque la versión cambió', async () => {
    const duena = await makeMember(db);
    const p = await foto('galeria_cuadrada');
    await saveGallerySlot(db, duena, 3, { photoId: p.id, alt: 'Reformer' }, { expectedVersion: null });
    // Lo que vuelve ya viene limpio, para que la pantalla muestre lo guardado.
    const r = await saveGallerySlot(db, duena, 3, { photoId: p.id.toUpperCase(), alt: '  Reformer junto a la ventana ' }, { expectedVersion: null, force: true });
    expect(r).toEqual({ version: 2, missingAlt: false, value: { photoId: p.id, alt: 'Reformer junto a la ventana' } });
  });
});
