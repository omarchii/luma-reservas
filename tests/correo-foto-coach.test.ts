import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { LADO_FOTO_COACH, fotoCoachParaCorreo } from '@/lib/email/foto-coach';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';

vi.mock('server-only', () => ({}));

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

/** Un retrato de 600 × 800: los 100 px de arriba rojos y lo demás azul. Con el recorte desde arriba, el rojo queda arriba. */
async function retrato() {
  const franja = await sharp({ create: { width: 600, height: 100, channels: 3, background: '#d02020' } }).png().toBuffer();
  return sharp({ create: { width: 600, height: 800, channels: 3, background: '#2040c0' } })
    .composite([{ input: franja, top: 0, left: 0 }])
    .jpeg()
    .toBuffer();
}
async function colorEn(jpg: Buffer, x: number, y: number) {
  const { data, info } = await sharp(jpg).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return { r: data[i], g: data[i + 1], b: data[i + 2] };
}
const conCoach = async (photoId: string) => db.insert(teamMember).values({ name: 'Lía Sol', role: 'Instructora', kind: 'instructora', sortOrder: 1, photoId });

describe('la foto de la coach para los correos', () => {
  it('JPG de 160 × 160, recortado desde arriba (la cara queda dentro)', async () => {
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await retrato(), 'equipo', 'center', null);
    await conCoach(p.id);
    const jpg = (await fotoCoachParaCorreo(db, storage, p.id))!;
    const meta = await sharp(jpg).metadata();
    expect(meta).toMatchObject({ format: 'jpeg', width: LADO_FOTO_COACH, height: LADO_FOTO_COACH });
    expect(LADO_FOTO_COACH).toBe(160);
    const arriba = await colorEn(jpg, 80, 5);
    expect(arriba.r).toBeGreaterThan(150);
    expect(arriba.b).toBeLessThan(100);
    const abajo = await colorEn(jpg, 80, 150);
    expect(abajo.b).toBeGreaterThan(150);
    expect(abajo.r).toBeLessThan(100);
  });

  it('una foto que no es de la ficha de nadie del equipo (la de una cuenta, por ejemplo) no sale', async () => {
    const storage = memoryStorage();
    const p = await storePhoto(db, storage, await retrato(), 'equipo', 'center', null);
    expect(await fotoCoachParaCorreo(db, storage, p.id)).toBeNull();
  });

  it('un id que no existe, o una foto que ya no está guardada: null', async () => {
    const storage = memoryStorage();
    expect(await fotoCoachParaCorreo(db, storage, randomUUID())).toBeNull();
    const p = await storePhoto(db, storage, await retrato(), 'equipo', 'center', null);
    await conCoach(p.id);
    storage.files.clear();
    expect(await fotoCoachParaCorreo(db, storage, p.id)).toBeNull();
  });
});
