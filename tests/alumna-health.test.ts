import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { getHealth, needsHealthPrompt, saveHealth, skipHealth } from '@/lib/alumna/health';
import { HEALTH_CONSENT_VERSION } from '@/lib/alumna/legal';
import { loadAlumna } from '@/lib/alumna/student';
import { createTestDb } from './helpers/db';

const NOW = new Date('2026-11-25T15:00:00Z');
const LATER = new Date('2026-12-02T15:00:00Z');
const SALUD = { hasInjury: true, injury: ' Rodilla derecha operada en 2024 ', pregnant: false, emergencyName: 'Laura Martínez', emergencyPhone: '998 310 2244', consent: true };

let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: 'Sofía', email: 'sofia@prueba.mx' });
});

const row = async () => (await db.select().from(studentHealth).where(eq(studentHealth.studentId, id)))[0];
const asked = async () => (await db.select({ at: student.healthAskedAt }).from(student).where(eq(student.id, id)))[0].at;

describe('guardar lo de salud', () => {
  it('con el permiso marcado, guarda los datos y el permiso con su fecha y versión', async () => {
    await saveHealth(db, id, SALUD, NOW);
    expect(await row()).toMatchObject({ hasInjury: true, injury: 'Rodilla derecha operada en 2024', pregnant: false, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: null });
    expect((await row()).consentAt?.toISOString()).toBe(NOW.toISOString());
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: true, injury: 'Rodilla derecha operada en 2024', consentAt: NOW });
  });

  it('sin contestar la lesión queda «no contestó», distinto de «No»', async () => {
    await saveHealth(db, id, { ...SALUD, hasInjury: null, injury: '', pregnant: null }, NOW);
    expect(await row()).toMatchObject({ hasInjury: null, injury: '', pregnant: null });
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: null, injury: '' });
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '' }, LATER);
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: false, injury: '' });
  });

  it('con «Sí» pide cuál; con «No» o sin contestar no guarda el texto', async () => {
    await expect(saveHealth(db, id, { ...SALUD, injury: '   ' }, NOW)).rejects.toMatchObject({ field: 'injury', message: 'Cuéntanos cuál, en pocas palabras.' });
    expect(await row()).toBeUndefined();
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: 'quedó escrito antes de marcar No' }, NOW);
    expect(await row()).toMatchObject({ hasInjury: false, injury: '' });
    await saveHealth(db, id, { ...SALUD, hasInjury: null, injury: 'quedó escrito' }, LATER);
    expect(await row()).toMatchObject({ hasInjury: null, injury: '' });
  });

  it('sin marcar el permiso no guarda nada', async () => {
    await expect(saveHealth(db, id, { ...SALUD, consent: false }, NOW)).rejects.toMatchObject({ field: 'consent', message: 'Marca la casilla para guardar tus datos de salud.' });
    expect(await row()).toBeUndefined();
    expect(await asked()).toBeNull();
  });

  it('deja anotado que ya se le pidió, y no se le vuelve a pedir', async () => {
    expect(needsHealthPrompt((await loadAlumna(db, id))!)).toBe(true);
    await saveHealth(db, id, SALUD, NOW);
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
    expect(needsHealthPrompt((await loadAlumna(db, id))!)).toBe(false);
  });

  it('actualizarla después cambia los datos y conserva la fecha del permiso', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '', pregnant: true }, LATER);
    const h = await row();
    expect(h).toMatchObject({ hasInjury: false, injury: '', pregnant: true });
    expect(h.consentAt?.toISOString()).toBe(NOW.toISOString());
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
  });

  it('el contacto de emergencia puede ir vacío, pero no con un celular a medias', async () => {
    await saveHealth(db, id, { ...SALUD, emergencyName: '', emergencyPhone: '' }, NOW);
    expect(await row()).toMatchObject({ emergencyName: '', emergencyPhone: '' });
    await expect(saveHealth(db, id, { ...SALUD, emergencyPhone: '998 31' }, LATER)).rejects.toMatchObject({ field: 'emergencyPhone' });
  });

  it('si retiró el permiso, guardar de nuevo lo da otra vez con fecha nueva', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await db.update(studentHealth).set({ consentWithdrawnAt: new Date('2026-11-30T15:00:00Z') }).where(eq(studentHealth.studentId, id));
    expect((await getHealth(db, id))?.consentAt).toBeNull();
    await saveHealth(db, id, SALUD, LATER);
    const h = await row();
    expect(h.consentAt?.toISOString()).toBe(LATER.toISOString());
    expect(h.consentWithdrawnAt).toBeNull();
  });

  it('si el permiso es de una versión vieja del texto, guardar lo renueva con fecha y versión nuevas', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await db.update(studentHealth).set({ consentVersion: '2025-01' }).where(eq(studentHealth.studentId, id));
    await saveHealth(db, id, SALUD, LATER);
    const h = await row();
    expect(h.consentAt?.toISOString()).toBe(LATER.toISOString());
    expect(h).toMatchObject({ consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: null });
  });

  it('con datos ya guardados, sin marcar el permiso no cambia nada', async () => {
    await saveHealth(db, id, SALUD, NOW);
    const before = await row();
    await expect(saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '', consent: false }, LATER)).rejects.toMatchObject({ field: 'consent' });
    expect(await row()).toEqual(before);
  });

  it('si llega algo que no es un formulario, el error va en español', async () => {
    await expect(saveHealth(db, id, null, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.' });
    expect(await row()).toBeUndefined();
  });
});

describe('saltar lo de salud', () => {
  it('no guarda nada y no se le vuelve a pedir', async () => {
    await skipHealth(db, id, NOW);
    expect(await row()).toBeUndefined();
    expect(await getHealth(db, id)).toBeNull();
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
  });

  it('saltarla dos veces conserva la primera fecha', async () => {
    await skipHealth(db, id, NOW);
    await skipHealth(db, id, LATER);
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
  });
});
