import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { setting } from '@/db/schema';
import { HEALTH_CONSENT_VERSION, TERMS_VERSION } from '@/lib/alumna/legal';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY, getLegalTexts, legalTextsSchema, seedLegalTexts } from '@/lib/legal/texts';
import { createTestDb } from './helpers/db';

describe('los textos legales de arranque', () => {
  it('pasan su esquema y llevan las versiones de hoy: nadie que ya aceptó queda fuera', () => {
    expect(legalTextsSchema.safeParse(DEFAULT_LEGAL_TEXTS).success).toBe(true);
    expect(DEFAULT_LEGAL_TEXTS.version).toBe(TERMS_VERSION);
    expect(DEFAULT_LEGAL_TEXTS.permisoSalud.version).toBe(HEALTH_CONSENT_VERSION);
    expect(DEFAULT_LEGAL_TEXTS.permisoSalud.texto).toBe('Acepto que LÜMA guarde estos datos de salud para cuidar mi clase.');
  });

  it('son los de la web', () => {
    expect(DEFAULT_LEGAL_TEXTS.terminos.secciones.map((s) => s.titulo)).toEqual([
      'Reservaciones', 'Política de Cancelación', 'Paquetes', 'Salud y Seguridad', 'Código de Conducta', 'Qué Traer a Clase', 'Fotografías y Videos', 'Modificaciones', 'Contacto',
    ]);
    expect(DEFAULT_LEGAL_TEXTS.privacidad.secciones.map((s) => s.titulo)).toEqual([
      'Información que Recopilamos', 'Uso de la Información', 'Protección de Datos', 'Compartir Información', 'Tus Derechos', 'Cookies', 'Contacto',
    ]);
    expect(DEFAULT_LEGAL_TEXTS.terminos.actualizado).toBe('2026-10-31');
    // Privacidad cambió el 2026-12-05: lo de las copias de seguridad (abajo).
    expect(DEFAULT_LEGAL_TEXTS.privacidad.actualizado).toBe('2026-12-05');
  });

  // D-62: los Términos se aceptan con la casilla al crear la cuenta; su párrafo de entrada ya no hace falta.
  it('Términos va sin párrafo de entrada; Privacidad conserva el suyo', () => {
    expect(DEFAULT_LEGAL_TEXTS.terminos.intro).toBe('');
    expect(DEFAULT_LEGAL_TEXTS.privacidad.intro).toMatch(/^En LÜMA Pilates, respetamos tu privacidad/);
    expect(JSON.stringify(DEFAULT_LEGAL_TEXTS)).not.toContain('Bienvenida a LÜMA');
    expect(legalTextsSchema.safeParse({ ...DEFAULT_LEGAL_TEXTS, privacidad: { ...DEFAULT_LEGAL_TEXTS.privacidad, intro: '' } }).success).toBe(false);
  });

  it('Privacidad dice que lo de salud que se borra puede quedar un tiempo en las copias de seguridad, sin plazo', () => {
    const proteccion = DEFAULT_LEGAL_TEXTS.privacidad.secciones.find((s) => s.titulo === 'Protección de Datos')!;
    const texto = proteccion.bloques.map((b) => (b.tipo === 'parrafo' ? b.texto : '')).join(' ');
    expect(texto).toContain('Si borras tus datos de salud, los quitamos de la app al momento');
    expect(texto).toContain('copias de seguridad');
    expect(texto).not.toMatch(/\d+\s*días/);
    // Cambió Privacidad, así que cambia su versión; el permiso de salud sigue igual (no se le vuelve a pedir a nadie).
    expect(TERMS_VERSION).toBe('2026-12');
    expect(HEALTH_CONSENT_VERSION).toBe('2026-12');
  });

  it('no traen datos de contacto: los pone la página desde Datos del estudio', () => {
    const text = JSON.stringify(DEFAULT_LEGAL_TEXTS);
    for (const dato of [SEED_SETTINGS.contacto.correo, SEED_SETTINGS.contacto.whatsapp, '998', 'Las Torres', SEED_SETTINGS.direccion.cp]) expect(text).not.toContain(dato);
    const contacto = DEFAULT_LEGAL_TEXTS.terminos.secciones.at(-1)!.bloques;
    expect(contacto.at(-1)).toEqual({ tipo: 'contacto' });
  });
});

describe('leer y cargar', () => {
  it('sin fila, valen los de arranque (una copia)', async () => {
    const db = await createTestDb();
    const t = await getLegalTexts(db);
    expect(t).toEqual(DEFAULT_LEGAL_TEXTS);
    t.version = 'otra';
    expect((await getLegalTexts(db)).version).toBe(TERMS_VERSION);
  });

  it('con fila, vale la guardada', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, version: '2027-01' } });
    expect((await getLegalTexts(db)).version).toBe('2027-01');
  });

  it('una entrada de Términos ya guardada se sigue leyendo', async () => {
    const db = await createTestDb();
    const terminos = { ...DEFAULT_LEGAL_TEXTS.terminos, intro: 'Bienvenida a LÜMA Pilates.' };
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, terminos, bases: { terminos: { intro: terminos.intro, secciones: terminos.secciones } } } });
    const t = await getLegalTexts(db);
    expect(t.terminos.intro).toBe('Bienvenida a LÜMA Pilates.');
    expect(t.bases.terminos?.intro).toBe('Bienvenida a LÜMA Pilates.');
  });

  it('con una fila que no pasa el esquema, valen los de arranque y el registro dice dónde', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { version: '' } });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(await getLegalTexts(db)).toEqual(DEFAULT_LEGAL_TEXTS);
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('la carga los pone una vez', async () => {
    const db = await createTestDb();
    expect(await seedLegalTexts(db)).toBe(true);
    expect(await seedLegalTexts(db)).toBe(false);
    expect(await getLegalTexts(db)).toEqual(DEFAULT_LEGAL_TEXTS);
  });
});

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Los últimos 7 dígitos del número (el local: «407 8307»), con espacios, guiones o puntos entre ellos o sin nada. */
const digits = (phone: string) => phone.replace(/\D/g, '').slice(-7).split('').join('[\\s.-]*');

/** Lo que no debe aparecer en el código, armado con los datos de arranque: si cambian, la prueba los sigue. */
function contactPattern(): RegExp {
  const { contacto, direccion } = SEED_SETTINGS;
  const parts = [
    ...new Set([digits(contacto.telefono), digits(contacto.whatsapp)]),
    escape(contacto.correo.split('@')[0]), // basta el nombre del correo: «lumapilates.cun»
    escape(direccion.direccion),
    escape(direccion.direccion.split(/\s+(?=\S*\d)/)[0]), // también la calle sola, hasta la primera palabra con número: «Av. Las Torres»
    ...(direccion.cp ? [`(?<!\\d)${escape(direccion.cp)}(?!\\d)`] : []),
  ];
  return new RegExp(parts.join('|'), 'i');
}

describe('el contacto del estudio no está escrito en el código', () => {
  it('el patrón reconoce el teléfono escrito de varias formas, el correo, la calle y el código postal', () => {
    const re = contactPattern();
    for (const s of ['407-8307', '998.407.8307', '+52 998 407 8307', '9984078307', 'LumaPilates.Cun@gmail.com', 'Av. Las Torres', `CP ${SEED_SETTINGS.direccion.cp}`]) {
      expect(s).toMatch(re);
    }
    expect('998 407 830').not.toMatch(re);
  });

  it('nada de la app de la alumna ni de los textos legales trae el teléfono, el correo o la dirección del estudio', () => {
    // Salen de «Datos del estudio» (src/lib/alumna/contacto.ts). Los textos de prueba (tests/) sí pueden traerlos.
    const src = join(__dirname, '..', 'src');
    const dirs = ['lib/alumna', 'lib/legal', 'app/alumna', 'components/alumna'];
    const files = dirs
      .flatMap((d) => (readdirSync(join(src, d), { recursive: true }) as string[]).map((f) => `${d}/${f.replaceAll('\\', '/')}`))
      .filter((f) => /\.(ts|tsx)$/.test(f));
    const re = contactPattern();
    const found = files.filter((f) => re.test(readFileSync(join(src, f), 'utf8')));
    expect(found).toEqual([]);
  });
});
