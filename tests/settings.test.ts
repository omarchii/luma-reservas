import { desc } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, setting } from '@/db/schema';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { syncCatalog } from '@/lib/permissions/service';
import { getSetting, readAllSettings, saveSetting, saveSettings, writeSettingRow } from '@/lib/settings/service';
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

describe('saveSettings (un Guardar por pantalla)', () => {
  const redes = { instagram: 'https://instagram.com/lumapilates.cun' };

  it('guarda varios grupos en una sola vez', async () => {
    const duena = await makeMember(db);
    const r = await saveSettings(db, duena, [
      { key: 'contacto', value: contacto, expectedVersion: null },
      { key: 'redes', value: redes, expectedVersion: null },
    ]);
    expect(r.map((x) => [x.key, x.version])).toEqual([['contacto', 1], ['redes', 1]]);
    expect((await getSetting(db, 'redes'))?.version).toBe(1);
  });

  it('si una parte choca, no guarda ninguna y dice cuál', async () => {
    const duena = await makeMember(db);
    await saveSetting(db, duena, 'redes', redes, { expectedVersion: null });
    const err = await saveSettings(db, duena, [
      { key: 'contacto', value: contacto, expectedVersion: null },
      { key: 'redes', value: { instagram: 'https://instagram.com/otra' }, expectedVersion: null },
    ]).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(err.keys).toEqual(['redes']);
    expect(await getSetting(db, 'contacto')).toBeNull();
  });

  it('si una parte trae un dato malo, no guarda ninguna y marca el campo con su grupo', async () => {
    const duena = await makeMember(db);
    const err = await saveSettings(db, duena, [
      { key: 'contacto', value: contacto, expectedVersion: null },
      { key: 'horario', value: { renglones: [{ dias: 'Lunes', horas: 'x'.repeat(40) }] }, expectedVersion: null },
    ]).catch((e) => e);
    expect(err).toBeInstanceOf(UserFacingError);
    expect(err.field).toBe('horario-renglones.0.horas');
    expect(await getSetting(db, 'contacto')).toBeNull();
  });

  it('una sola entrada en la bitácora con todo lo que cambió', async () => {
    const duena = await makeMember(db);
    await saveSettings(db, duena, [
      { key: 'contacto', value: contacto, expectedVersion: null },
      { key: 'redes', value: redes, expectedVersion: null },
    ]);
    const rows = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt));
    expect(rows.filter((r) => r.action === 'estudio.guardar')).toHaveLength(1);
    expect(rows[0].summary).toMatch(/^Cambió .* del estudio$/);
  });

  it('rechaza claves repetidas', async () => {
    const duena = await makeMember(db);
    const err = await saveSettings(db, duena, [
      { key: 'redes', value: redes, expectedVersion: null },
      { key: 'redes', value: redes, expectedVersion: null },
    ]).catch((e) => e);
    expect(err).toBeInstanceOf(UserFacingError);
    expect(err.message).toBe('Revisa los datos.');
  });

  it('un grupo igual a lo guardado no choca aunque traiga una versión vieja', async () => {
    const duena = await makeMember(db);
    await saveSetting(db, duena, 'redes', redes, { expectedVersion: null });
    const r = await saveSettings(db, duena, [
      { key: 'redes', value: redes, expectedVersion: 99 },
      { key: 'contacto', value: contacto, expectedVersion: null },
    ]);
    expect(r.map((x) => [x.key, x.version])).toEqual([['redes', 1], ['contacto', 1]]);
  });

  it('si falla una escritura, deshace las anteriores', async () => {
    const duena = await makeMember(db);
    const real = db.transaction.bind(db);
    vi.spyOn(db, 'transaction').mockImplementationOnce(((fn: (tx: Db) => Promise<unknown>) =>
      real(async (tx) => {
        const insert = tx.insert.bind(tx);
        let n = 0;
        (tx as { insert: unknown }).insert = ((t: never) => {
          if (++n === 2) throw new Error('falla simulada');
          return insert(t);
        }) as never;
        return fn(tx as Db);
      })) as never);
    await expect(
      saveSettings(db, duena, [
        { key: 'contacto', value: contacto, expectedVersion: null },
        { key: 'redes', value: redes, expectedVersion: null },
      ]),
    ).rejects.toThrow('falla simulada');
    expect(await getSetting(db, 'contacto')).toBeNull();
    expect(await getSetting(db, 'redes')).toBeNull();
  });
});
