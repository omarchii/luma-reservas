import { describe, expect, it } from 'vitest';
import { setting } from '@/db/schema';
import { loadPoliticas, politicasTab } from '@/lib/alumna/politicas';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { createTestDb } from './helpers/db';

describe('la pestaña', () => {
  it('abre en Términos; con ?ver=privacidad, en Privacidad', () => {
    expect(politicasTab(undefined)).toBe('terminos');
    expect(politicasTab('privacidad')).toBe('privacidad');
    expect(politicasTab(['privacidad', 'terminos'])).toBe('terminos');
    expect(politicasTab('otra')).toBe('terminos');
  });
});

describe('loadPoliticas', () => {
  it('trae los textos vigentes con su fecha en palabras y el contacto de Datos del estudio', async () => {
    const db = await createTestDb();
    await db.insert(setting).values([
      { key: 'contacto', value: SEED_SETTINGS.contacto },
      { key: 'direccion', value: SEED_SETTINGS.direccion },
      { key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, privacidad: { ...DEFAULT_LEGAL_TEXTS.privacidad, actualizado: '2027-01-05' } } },
    ]);
    const p = await loadPoliticas(db);
    expect(p.terminos).toMatchObject({ actualizadoTexto: '31 de octubre de 2026', secciones: DEFAULT_LEGAL_TEXTS.terminos.secciones });
    expect(p.privacidad.actualizadoTexto).toBe('5 de enero de 2027');
    expect(p.contacto).toMatchObject({ correo: 'lumapilates.cun@gmail.com', whatsapp: { texto: '+52 998 407 8307' }, ciudad: 'Cancún, Quintana Roo, México' });
  });
});
