import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { setting, student } from '@/db/schema';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { isProfileComplete, saveProfile, splitName, updateProfile } from '@/lib/alumna/profile';
import { loadAlumna } from '@/lib/alumna/student';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { createTestDb } from './helpers/db';

// 25 de noviembre, 10:30 PM en Cancún (UTC-5): en UTC ya es 26.
const NOW = new Date('2026-11-26T03:30:00Z');
const DATOS = { name: ' Sofía ', lastName: 'Martínez', phone: '998 214 5530', birthDate: '1995-03-14' };

let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: '', email: 'sofia@prueba.mx', emailVerified: true });
});

const row = async () => (await db.select().from(student).where(eq(student.id, id)))[0];

describe('guardar sus datos', () => {
  it('los deja limpios, con el celular en un solo formato', async () => {
    await saveProfile(db, id, DATOS, NOW);
    expect(await row()).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 214 5530', birthDate: '1995-03-14' });
  });

  it('la primera vez anota que aceptó los términos y desde cuándo es alumna, con el día de Cancún', async () => {
    await saveProfile(db, id, DATOS, NOW);
    const s = await row();
    expect(s.termsAcceptedAt?.toISOString()).toBe(NOW.toISOString());
    expect(s.termsVersion).toBe(TERMS_VERSION);
    expect(s.memberSince).toBe('2026-11-25');
  });

  it('guardar otra vez no mueve la fecha de los términos ni el «alumna desde»', async () => {
    await saveProfile(db, id, DATOS, NOW);
    await saveProfile(db, id, { ...DATOS, name: 'Sofi' }, new Date('2027-01-10T15:00:00Z'));
    const s = await row();
    expect(s.name).toBe('Sofi');
    expect(s.termsAcceptedAt?.toISOString()).toBe(NOW.toISOString());
    expect(s.memberSince).toBe('2026-11-25');
  });

  it.each([
    [{ ...DATOS, name: '  ' }, 'name', 'Escribe tu nombre.'],
    [{ ...DATOS, lastName: '' }, 'lastName', 'Escribe tu apellido.'],
    [{ ...DATOS, phone: '' }, 'phone', 'Escribe tu celular.'],
    [{ ...DATOS, phone: '998 21' }, 'phone', 'Revisa tu celular: le faltan o le sobran números.'],
    [{ ...DATOS, phone: 'mi celular' }, 'phone', 'Revisa tu celular: le faltan o le sobran números.'],
    [{ ...DATOS, birthDate: '' }, 'birthDate', 'Escribe tu fecha de nacimiento.'],
    [{ ...DATOS, birthDate: '1995-02-30' }, 'birthDate', 'Revisa tu fecha de nacimiento.'],
    [{ ...DATOS, birthDate: '2026-11-26' }, 'birthDate', 'Revisa tu fecha de nacimiento.'],
    [{ ...DATOS, birthDate: '1850-01-01' }, 'birthDate', 'Revisa tu fecha de nacimiento.'],
  ])('rechaza %j y dice en qué campo', async (datos, field, message) => {
    await expect(saveProfile(db, id, datos, NOW)).rejects.toMatchObject({ field, message });
    expect((await row()).termsAcceptedAt).toBeNull();
  });

  it.each([null, 'texto', 42])('si no llega un formulario (%j), lo dice en español', async (raw) => {
    await expect(saveProfile(db, id, raw, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.' });
  });

  it('los campos de más se ignoran: la cuenta, el correo, «alumna desde» y la versión de los términos los pone el servidor', async () => {
    await saveProfile(db, id, { ...DATOS, active: false, email: 'x@x.mx', memberSince: '2000-01-01', termsVersion: 'x', termsAcceptedAt: '2000-01-01', id: 'otro' }, NOW);
    const s = await row();
    expect(s).toMatchObject({ id, active: true, email: 'sofia@prueba.mx', memberSince: '2026-11-25', termsVersion: TERMS_VERSION });
    expect(s.termsAcceptedAt?.toISOString()).toBe(NOW.toISOString());
  });

  it('si la cuenta no existe, lo dice sin tecnicismos', async () => {
    await expect(saveProfile(db, 'no-existe', DATOS, NOW)).rejects.toMatchObject({ message: 'No encontramos tu cuenta. Entra de nuevo.' });
  });

  it('la versión que acepta es la de los textos legales vigentes', async () => {
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, version: '2027-01' } });
    await saveProfile(db, id, DATOS, NOW);
    expect((await row()).termsVersion).toBe('2027-01');
  });
});

describe('¿ya completó sus datos?', () => {
  it('solo con nombre, apellido, celular, nacimiento y términos', async () => {
    expect(isProfileComplete(await row())).toBe(false);
    await saveProfile(db, id, DATOS, NOW);
    expect(isProfileComplete(await row())).toBe(true);
    await db.update(student).set({ phone: null }).where(eq(student.id, id));
    expect(isProfileComplete(await row())).toBe(false);
  });
});

describe('repartir el nombre que llega de Google', () => {
  it.each([
    ['Sofía Martínez López', { name: 'Sofía', lastName: 'Martínez López' }],
    ['  Sofía  ', { name: 'Sofía', lastName: '' }],
    ['', { name: '', lastName: '' }],
  ])('%j', (full, parts) => {
    expect(splitName(full)).toEqual(parts);
  });
});

describe('leer a la alumna', () => {
  it('trae sus datos y si ya los completó', async () => {
    expect(await loadAlumna(db, id)).toMatchObject({ id, email: 'sofia@prueba.mx', name: '', profileComplete: false, healthAskedAt: null, firstTime: { key: 'datos', name: 'Tus datos', n: 1, of: 2 } });
    await saveProfile(db, id, DATOS, NOW);
    expect(await loadAlumna(db, id)).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 214 5530', memberSince: '2026-11-25', profileComplete: true, firstTime: { key: 'conocete', name: 'Conócete', n: 2, of: 2 } });
  });

  it('una cuenta desactivada o que no existe no es nadie', async () => {
    await db.update(student).set({ active: false }).where(eq(student.id, id));
    expect(await loadAlumna(db, id)).toBeNull();
    expect(await loadAlumna(db, 'no-existe')).toBeNull();
  });
});

describe('Mis datos › Cambiar', () => {
  const LATER = new Date('2026-12-02T15:00:00Z');

  beforeEach(async () => {
    await saveProfile(db, id, DATOS, NOW);
  });

  it('cambia solo lo que llega', async () => {
    await updateProfile(db, id, { phone: '+1 415 555 0100' }, LATER);
    expect(await row()).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+1 415 555 0100', birthDate: '1995-03-14' });
    await updateProfile(db, id, { name: ' Sofi ', lastName: 'Martínez Ruiz' }, LATER);
    expect(await row()).toMatchObject({ name: 'Sofi', lastName: 'Martínez Ruiz', phone: '+1 415 555 0100' });
  });

  it('no mueve la fecha de los términos ni el «alumna desde»', async () => {
    const before = await row();
    await updateProfile(db, id, { birthDate: '1994-07-02' }, LATER);
    const after = await row();
    expect(after.birthDate).toBe('1994-07-02');
    expect(after.termsAcceptedAt).toEqual(before.termsAcceptedAt);
    expect(after.memberSince).toBe(before.memberSince);
  });

  it('lo que no es un dato suyo se ignora', async () => {
    await updateProfile(db, id, { name: 'Ana', email: 'otra@prueba.mx', termsVersion: 'x', active: false }, LATER);
    expect(await row()).toMatchObject({ name: 'Ana', email: 'sofia@prueba.mx', active: true });
  });

  it('revisa cada dato como Tus datos', async () => {
    await expect(updateProfile(db, id, { name: '  ' }, LATER)).rejects.toMatchObject({ field: 'name', message: 'Escribe tu nombre.' });
    await expect(updateProfile(db, id, { phone: '998 21' }, LATER)).rejects.toMatchObject({ field: 'phone' });
    await expect(updateProfile(db, id, { birthDate: '2027-01-01' }, LATER)).rejects.toMatchObject({ field: 'birthDate', message: 'Revisa tu fecha de nacimiento.' });
    await expect(updateProfile(db, id, { birthDate: '1995-02-30' }, LATER)).rejects.toMatchObject({ field: 'birthDate' });
    expect(await row()).toMatchObject({ name: 'Sofía', phone: '+52 998 214 5530', birthDate: '1995-03-14' });
  });

  it('sin ningún dato, el error va en español', async () => {
    await expect(updateProfile(db, id, {}, LATER)).rejects.toMatchObject({ message: 'Revisa los datos.' });
    await expect(updateProfile(db, id, null, LATER)).rejects.toMatchObject({ message: 'Revisa los datos.' });
  });

  it('si la cuenta ya no existe, lo dice', async () => {
    await expect(updateProfile(db, 'no-existe', { name: 'Ana' }, LATER)).rejects.toMatchObject({ message: 'No encontramos tu cuenta. Entra de nuevo.' });
  });
});
