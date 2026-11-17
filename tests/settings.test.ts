import { desc } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog } from '@/db/schema';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { syncCatalog } from '@/lib/permissions/service';
import { getSetting, readAllSettings, saveSetting } from '@/lib/settings/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

const contacto = { telefono: '+52 998 407 8307', whatsapp: '52 998 407 8307', correo: 'LumaPilates.cun@gmail.com ' };

describe('saveSetting', () => {
  it('guarda, normaliza y sube la versión', async () => {
    const duena = await makeMember(db);
    const r = await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: null });
    expect(r.version).toBe(1);
    expect(r.value).toEqual({ telefono: '+52 998 407 8307', whatsapp: '529984078307', correo: 'lumapilates.cun@gmail.com' });
    const s = await getSetting(db, 'contacto');
    expect(s?.version).toBe(1);
    expect(s?.value.whatsapp).toBe('529984078307');
  });

  it('no deja a quien no tiene permiso', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    await expect(saveSetting(db, coach, 'contacto', contacto, { expectedVersion: null })).rejects.toThrow('No tienes permiso');
  });

  it('rechaza un grupo que no existe', async () => {
    const duena = await makeMember(db);
    await expect(saveSetting(db, duena, 'precios', {}, { expectedVersion: null })).rejects.toThrow('Revisa los datos.');
  });

  it('marca el campo con error, incluso dentro del horario', async () => {
    const duena = await makeMember(db);
    const err = await saveSetting(db, duena, 'horario', { renglones: [{ dias: 'Lunes a viernes', horas: 'x'.repeat(33) }] }, { expectedVersion: null }).catch((e) => e);
    expect(err).toBeInstanceOf(UserFacingError);
    expect(err.field).toBe('renglones.0.horas');
    expect(err.message).toBe('El horario puede tener hasta 32 letras.');
  });

  it('rechaza enlaces que no son https', async () => {
    const duena = await makeMember(db);
    await expect(saveSetting(db, duena, 'reservas', { enlaceReservas: 'luma-pilates.as.me' }, { expectedVersion: null })).rejects.toThrow('debe empezar con https://');
  });

  it('avisa si alguien más guardó antes, y deja forzar', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    await saveSetting(db, a, 'contacto', contacto, { expectedVersion: null });
    await saveSetting(db, a, 'contacto', { ...contacto, telefono: '998 111 2222' }, { expectedVersion: 1 });
    await expect(saveSetting(db, b, 'contacto', { ...contacto, telefono: '998 333 4444' }, { expectedVersion: 1 })).rejects.toBeInstanceOf(ConflictError);
    const forced = await saveSetting(db, b, 'contacto', { ...contacto, telefono: '998 333 4444' }, { expectedVersion: 1, force: true });
    expect(forced.version).toBe(3);
    expect((await getSetting(db, 'contacto'))?.value.telefono).toBe('998 333 4444');
  });

  it('anota en la bitácora qué cambió, en palabras simples', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: null });
    await saveSetting(db, duena, 'contacto', { ...contacto, telefono: '998 111 2222' }, { expectedVersion: 1 });
    const [last] = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt), desc(auditLog.id)).limit(1);
    expect(last).toMatchObject({ action: 'estudio.guardar', entity: 'estudio', entityId: 'contacto', summary: 'Cambió el teléfono del estudio' });
  });

  it('si no cambió nada, no sube la versión ni anota', async () => {
    const duena = await makeMember(db);
    await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: null });
    const before = (await db.select().from(auditLog)).length;
    const r = await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: 1 });
    expect(r.version).toBe(1);
    expect((await db.select().from(auditLog)).length).toBe(before);
  });
});

describe('readAllSettings', () => {
  it('devuelve todos los grupos, con null los que faltan', async () => {
    const duena = await makeMember(db);
    await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: null });
    const all = await readAllSettings(db);
    expect(all.contacto?.value.telefono).toBe('+52 998 407 8307');
    expect(all.horario).toBeNull();
    expect(Object.keys(all).sort()).toEqual(['contacto', 'direccion', 'horario', 'redes', 'reservas']);
  });
});
