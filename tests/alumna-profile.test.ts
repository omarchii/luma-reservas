import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { setting, student } from '@/db/schema';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { MARCA_TERMINOS, TEXTOS_CAMBIARON, isProfileComplete, saveProfile, splitName, updateProfile } from '@/lib/alumna/profile';
import { loadAlumna } from '@/lib/alumna/student';
import { hayTextosPendientes } from '@/lib/alumna/textos-pendientes';
import { guardarTexto, leerTextos } from '@/lib/equipo/textos';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

// 25 de noviembre, 10:30 PM en Cancún (UTC-5): en UTC ya es 26.
const NOW = new Date('2026-11-26T03:30:00Z');
const SIN_CASILLA = { name: ' Sofía ', lastName: 'Martínez', phone: '998 111 5530', birthDate: '1995-03-14' };
const DATOS = { ...SIN_CASILLA, aceptaTerminos: true, versionVista: TERMS_VERSION };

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
    expect(await row()).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 111 5530', birthDate: '1995-03-14' });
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
    // De México le faltan números (el campo no deja escribir más de 10): lo dice como el dibujo de la 4c.
    [{ ...DATOS, phone: '998 21' }, 'phone', 'A tu celular le faltan números: son 10.'],
    [{ ...DATOS, phone: '+52 998 21' }, 'phone', 'A tu celular le faltan números: son 10.'],
    // Lo demás (letras, de otro país con números de más o de menos) no tiene texto dibujado: sigue el de antes.
    [{ ...DATOS, phone: 'mi celular' }, 'phone', 'Revisa tu celular: le faltan o le sobran números.'],
    [{ ...DATOS, phone: '+1 305 555 0100 1234' }, 'phone', 'Revisa tu celular: le faltan o le sobran números.'],
    [{ ...DATOS, phone: '+1 305 555' }, 'phone', 'Revisa tu celular: le faltan o le sobran números.'],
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

  it('la versión que acepta es la de los textos legales vigentes (la que enseñó la pantalla)', async () => {
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, version: '2027-01' } });
    await saveProfile(db, id, { ...DATOS, versionVista: '2027-01' }, NOW);
    expect((await row()).termsVersion).toBe('2027-01');
  });
});

/*
 * Caso 6 de Fable de la 2b: la primera aceptación anota la versión que enseñó la pantalla (`versionVista`), no la vigente
 * al guardar. Si Gerencia guardó un cambio de fondo mientras ella llenaba sus datos, queda la que leyó y la app le pide
 * aceptar la nueva.
 */
describe('la versión que enseñó «¿Cómo te llamas?»', () => {
  async function cambioDeFondo() {
    const g = await makeEquipo(db, 'duena');
    const d = (await leerTextos(db, g)).documentos.find((x) => x.documento === 'terminos')! as Extract<Awaited<ReturnType<typeof leerTextos>>['documentos'][number], { documento: 'terminos' | 'privacidad' }>;
    await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: 'Cambió de fondo.', secciones: d.secciones }, tipo: 'fondo', marca: d.marca }, NOW);
  }

  it('con la vigente, anota la vigente y no queda nada por aceptar', async () => {
    await saveProfile(db, id, { ...DATOS, versionVista: TERMS_VERSION }, NOW);
    const s = await row();
    expect(s.termsVersion).toBe(TERMS_VERSION);
    expect(await hayTextosPendientes(db, s.termsVersion)).toBe(false);
  });

  it('si cambió de fondo mientras llenaba sus datos, anota la que leyó y le queda la nueva por aceptar', async () => {
    const vista = TERMS_VERSION;
    await cambioDeFondo();
    await saveProfile(db, id, { ...DATOS, versionVista: vista }, NOW);
    const s = await row();
    expect(s.termsVersion).toBe(vista);
    expect(s.termsAcceptedAt?.toISOString()).toBe(NOW.toISOString());
    expect(await hayTextosPendientes(db, s.termsVersion)).toBe(true);
    // La app se los pide hasta que termine Conócete (tests/alumna-primera-vez-textos.test.ts).
    expect((await loadAlumna(db, id))!.textosPendientes).toBe(false);
  });

  it('una versión que nunca existió no se anota: le pide volver a leer', async () => {
    await expect(saveProfile(db, id, { ...DATOS, versionVista: '1999-01-01' }, NOW)).rejects.toMatchObject({ message: TEXTOS_CAMBIARON });
    expect((await row()).termsAcceptedAt).toBeNull();
  });

  it.each([42, '', 'x'.repeat(41)])('si la versión no viene bien (%j), dice «Revisa los datos.»', async (versionVista) => {
    await expect(saveProfile(db, id, { ...DATOS, versionVista }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.' });
  });

  it('guardar otra vez (ya aceptó) no mira la versión ni mueve la que aceptó', async () => {
    await saveProfile(db, id, { ...DATOS, versionVista: TERMS_VERSION }, NOW);
    await cambioDeFondo();
    await saveProfile(db, id, { ...DATOS, versionVista: '1999-01-01' }, NOW);
    expect((await row()).termsVersion).toBe(TERMS_VERSION);
  });
});

/*
 * D-62: la cuenta se crea con la casilla «Acepto los Términos y el Aviso de privacidad.». El servidor también la exige: solo
 * un `true` de verdad cuenta como aceptar, y sin él no se guarda nada (tampoco sus datos).
 */
describe('la casilla de Términos', () => {
  it.each([
    ['sin la casilla', {}],
    ['false', { aceptaTerminos: false }],
    ["'true' de texto", { aceptaTerminos: 'true' }],
    ['1', { aceptaTerminos: 1 }],
    ['null', { aceptaTerminos: null }],
    ['un objeto', { aceptaTerminos: { valor: true } }],
    ['sin ella y con la versión vista', { versionVista: TERMS_VERSION }],
    ['false y con la versión vista', { aceptaTerminos: false, versionVista: TERMS_VERSION }],
  ])('con %s no guarda nada y lo dice en su campo', async (_nombre, extra) => {
    const antes = await row();
    await expect(saveProfile(db, id, { ...SIN_CASILLA, ...extra }, NOW)).rejects.toMatchObject({ message: 'Marca la casilla para crear tu cuenta.', field: 'aceptaTerminos' });
    expect(await row()).toEqual(antes);
  });

  it('el aviso es el de la pantalla', () => {
    expect(MARCA_TERMINOS).toBe('Marca la casilla para crear tu cuenta.');
  });

  it('marcada, guarda sus datos, cuándo aceptó y la versión que vio', async () => {
    await saveProfile(db, id, { ...SIN_CASILLA, aceptaTerminos: true, versionVista: TERMS_VERSION }, NOW);
    expect(await row()).toMatchObject({ name: 'Sofía', termsAcceptedAt: NOW, termsVersion: TERMS_VERSION });
  });

  // F10 de la revisión 5a: sin la versión que enseñó la pantalla no se anota la vigente, que ella no vio. La pantalla
  // siempre la manda (profile-step.tsx): sin ella es una petición mal armada.
  it.each([
    ['sin la versión vista', {}],
    ['con la versión vacía (null)', { versionVista: null }],
  ])('marcada pero %s, no guarda nada y dice «Revisa los datos.»', async (_nombre, extra) => {
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, version: '2027-01' } });
    const antes = await row();
    await expect(saveProfile(db, id, { ...SIN_CASILLA, aceptaTerminos: true, ...extra }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: undefined });
    expect(await row()).toEqual(antes);
  });

  it('si algún dato está mal, primero dice ese dato', async () => {
    await expect(saveProfile(db, id, { ...SIN_CASILLA, name: '' }, NOW)).rejects.toMatchObject({ field: 'name' });
    await expect(saveProfile(db, id, { ...SIN_CASILLA, birthDate: '1995-02-30' }, NOW)).rejects.toMatchObject({ field: 'birthDate' });
  });

  it('quien ya los había aceptado guarda sin la casilla, y no se mueve ni cuándo ni qué versión aceptó', async () => {
    const antes = new Date('2026-11-01T15:00:00Z');
    await db.update(student).set({ termsAcceptedAt: antes, termsVersion: '2026-10' }).where(eq(student.id, id));
    await saveProfile(db, id, SIN_CASILLA, NOW);
    expect(await row()).toMatchObject({ name: 'Sofía', termsAcceptedAt: antes, termsVersion: '2026-10' });
    await saveProfile(db, id, { ...SIN_CASILLA, aceptaTerminos: true, versionVista: TERMS_VERSION }, NOW);
    expect(await row()).toMatchObject({ termsAcceptedAt: antes, termsVersion: '2026-10' });
  });

  it('Mis datos no sirve para saltársela: cambiar un dato no acepta nada', async () => {
    await updateProfile(db, id, { name: 'Sofi', aceptaTerminos: true, versionVista: TERMS_VERSION }, NOW);
    expect(await row()).toMatchObject({ name: 'Sofi', termsAcceptedAt: null, termsVersion: null });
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
    expect(await loadAlumna(db, id)).toMatchObject({ id, email: 'sofia@prueba.mx', name: '', profileComplete: false, healthAskedAt: null, firstTime: { key: 'datos', name: 'Tus datos', n: 1, of: 2, pages: ['Tus datos'] } });
    await saveProfile(db, id, DATOS, NOW);
    expect(await loadAlumna(db, id)).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 111 5530', memberSince: '2026-11-25', profileComplete: true, firstTime: { key: 'conocete', name: 'Conócete', n: 2, of: 2, pages: ['Tu salud'] } });
  });

  it('dice si ya aceptó los Términos: solo entonces «¿Cómo te llamas?» no enseña la casilla', async () => {
    expect((await loadAlumna(db, id))!.terminosAceptados).toBe(false);
    await saveProfile(db, id, DATOS, NOW);
    expect((await loadAlumna(db, id))!.terminosAceptados).toBe(true);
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
    expect(await row()).toMatchObject({ name: 'Sofía', phone: '+52 998 111 5530', birthDate: '1995-03-14' });
  });

  it('sin ningún dato, el error va en español', async () => {
    await expect(updateProfile(db, id, {}, LATER)).rejects.toMatchObject({ message: 'Revisa los datos.' });
    await expect(updateProfile(db, id, null, LATER)).rejects.toMatchObject({ message: 'Revisa los datos.' });
  });

  it('si la cuenta ya no existe, lo dice', async () => {
    await expect(updateProfile(db, 'no-existe', { name: 'Ana' }, LATER)).rejects.toMatchObject({ message: 'No encontramos tu cuenta. Entra de nuevo.' });
  });
});

// Una alumna que se borró (`pnpm alumna:borrar`) mientras tenía la pantalla abierta: lo que guarde no puede volver a su fila.
describe('con la cuenta sin activar no se guarda nada', () => {
  const NO = 'No encontramos tu cuenta. Entra de nuevo.';
  it('ni Tus datos ni Mis datos › Cambiar', async () => {
    await db.update(student).set({ active: false }).where(eq(student.id, id));
    const antes = await row();
    await expect(saveProfile(db, id, DATOS, NOW)).rejects.toThrow(NO);
    await expect(updateProfile(db, id, { name: 'Sofía', phone: '998 111 5530' }, NOW)).rejects.toThrow(NO);
    expect(await row()).toEqual(antes);
  });
});
