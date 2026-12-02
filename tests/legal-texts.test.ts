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
    expect(DEFAULT_LEGAL_TEXTS.permisoSalud.texto).toMatch(/^Acepto que LÜMA guarde estos datos de salud/);
  });

  it('son los de la web', () => {
    expect(DEFAULT_LEGAL_TEXTS.terminos.secciones.map((s) => s.titulo)).toEqual([
      'Reservaciones', 'Política de Cancelación', 'Paquetes', 'Salud y Seguridad', 'Código de Conducta', 'Qué Traer a Clase', 'Fotografías y Videos', 'Modificaciones', 'Contacto',
    ]);
    expect(DEFAULT_LEGAL_TEXTS.privacidad.secciones.map((s) => s.titulo)).toEqual([
      'Información que Recopilamos', 'Uso de la Información', 'Protección de Datos', 'Compartir Información', 'Tus Derechos', 'Cookies', 'Contacto',
    ]);
    expect(DEFAULT_LEGAL_TEXTS.terminos.actualizado).toBe('2026-10-31');
    expect(DEFAULT_LEGAL_TEXTS.privacidad.actualizado).toBe('2026-02-14');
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

describe('el contacto del estudio no está escrito en el código', () => {
  it('nada de la app de la alumna ni de los textos legales trae el teléfono, el correo o la dirección del estudio', () => {
    // Salen de «Datos del estudio» (src/lib/alumna/contacto.ts). Los textos de prueba (tests/) sí pueden traerlos.
    const src = join(__dirname, '..', 'src');
    const dirs = ['lib/alumna', 'lib/legal', 'app/alumna', 'components/alumna'];
    const files = dirs
      .flatMap((d) => (readdirSync(join(src, d), { recursive: true }) as string[]).map((f) => `${d}/${f.replaceAll('\\', '/')}`))
      .filter((f) => /\.(ts|tsx)$/.test(f));
    const found = files.filter((f) => /407 ?8307|4078307|lumapilates\.cun|Las Torres/.test(readFileSync(join(src, f), 'utf8')));
    expect(found).toEqual([]);
  });
});
