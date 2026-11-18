import { desc } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, setting } from '@/db/schema';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { syncCatalog } from '@/lib/permissions/service';
import { getSetting, readAllSettings, saveSetting, writeSettingRow } from '@/lib/settings/service';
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

describe('contacto', () => {
  it('agrega el 52 a un WhatsApp de 10 dígitos', async () => {
    const duena = await makeMember(db);
    const r = await saveSetting(db, duena, 'contacto', { ...contacto, whatsapp: '998 407 8307' }, { expectedVersion: null });
    expect((r.value as { whatsapp: string }).whatsapp).toBe('529984078307');
  });

  it('rechaza un teléfono con letras o con pocos números', async () => {
    const duena = await makeMember(db);
    const letras = await saveSetting(db, duena, 'contacto', { ...contacto, telefono: '998 abc' }, { expectedVersion: null }).catch((e) => e);
    expect(letras.field).toBe('telefono');
    expect(letras.message).toBe('Revisa el teléfono: usa solo números, espacios, +, paréntesis o guiones.');
    const corto = await saveSetting(db, duena, 'contacto', { ...contacto, telefono: '998 12' }, { expectedVersion: null }).catch((e) => e);
    expect(corto.message).toBe('Revisa el teléfono: le faltan números, escribe al menos 7.');
    await expect(saveSetting(db, duena, 'contacto', { ...contacto, telefono: '(998) 407-8307' }, { expectedVersion: null })).resolves.toMatchObject({ version: 1 });
  });
});

describe('guardar con una pestaña vieja', () => {
  it('si lo enviado es igual a lo guardado, no hay conflicto', async () => {
    const duena = await makeMember(db);
    await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: null });
    await saveSetting(db, duena, 'contacto', { ...contacto, telefono: '998 111 2222' }, { expectedVersion: 1 });
    const r = await saveSetting(db, duena, 'contacto', { ...contacto, telefono: '998 111 2222' }, { expectedVersion: 1 });
    expect(r.version).toBe(2);
  });
});

describe('primer guardado al mismo tiempo', () => {
  const value = { telefono: '998 111 2222', whatsapp: '529984078307', correo: 'a@b.mx' };

  it('si otra persona creó la fila entre la lectura y la escritura, es un conflicto', async () => {
    const duena = await makeMember(db);
    await db.insert(setting).values({ key: 'contacto', value: { ...value, telefono: '998 000 0000' }, version: 1, updatedBy: duena.id });
    await expect(writeSettingRow(db, 'contacto', value, duena.id, null, false)).rejects.toBeInstanceOf(ConflictError);
  });

  it('con forzar, actualiza la fila que creó la otra persona', async () => {
    const duena = await makeMember(db);
    await db.insert(setting).values({ key: 'contacto', value: { ...value, telefono: '998 000 0000' }, version: 1, updatedBy: duena.id });
    const r = await db.transaction((tx) => writeSettingRow(tx, 'contacto', value, duena.id, null, true));
    expect(r).toEqual({ version: 2, labels: ['el teléfono'], keys: ['telefono'] });
    expect((await getSetting(db, 'contacto'))?.value.telefono).toBe('998 111 2222');
  });

  it('dos primeros guardados forzados a la vez terminan bien', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db);
    await Promise.all([
      saveSetting(db, a, 'contacto', contacto, { expectedVersion: null, force: true }),
      saveSetting(db, b, 'contacto', { ...contacto, telefono: '998 333 4444' }, { expectedVersion: null, force: true }),
    ]);
    expect((await getSetting(db, 'contacto'))?.version).toBe(2);
  });
});
