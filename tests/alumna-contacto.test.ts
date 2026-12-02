import { describe, expect, it } from 'vitest';
import { setting } from '@/db/schema';
import { loadStudioContact, studioContactFrom, whatsappLink } from '@/lib/alumna/contacto';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { SETTING_SCHEMAS } from '@/lib/settings/schemas';
import { createTestDb } from './helpers/db';

/** Al leerse de la base, el horario pasa por su esquema (normalizeRows arma de nuevo sus textos). */
const HORARIO = SETTING_SCHEMAS.horario.parse(SEED_SETTINGS.horario).renglones.map((r) => `${r.dias} · ${r.horas}`);

describe('los datos del estudio', () => {
  it('salen de los ajustes, listos para la pantalla', () => {
    expect(studioContactFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, horario: SEED_SETTINGS.horario })).toEqual({
      telefono: { texto: '+52 998 407 8307', url: 'tel:+529984078307' },
      whatsapp: { texto: '+52 998 407 8307', digits: '529984078307' },
      correo: 'lumapilates.cun@gmail.com',
      ciudad: 'Cancún, Quintana Roo, México',
      horario: ['Lunes a Sábado · 6AM - 11AM · 5PM - 10PM', 'Domingo · Cerrado'],
    });
  });

  it('sin ajustes, nada', () => {
    expect(studioContactFrom({})).toEqual({ telefono: null, whatsapp: null, correo: null, ciudad: null, horario: [] });
  });

  it('se leen de la base', async () => {
    const db = await createTestDb();
    expect(await loadStudioContact(db)).toEqual({ telefono: null, whatsapp: null, correo: null, ciudad: null, horario: [] });
    await db.insert(setting).values([
      { key: 'contacto', value: SEED_SETTINGS.contacto },
      { key: 'horario', value: SEED_SETTINGS.horario },
    ]);
    expect(await loadStudioContact(db)).toMatchObject({ whatsapp: { digits: '529984078307' }, ciudad: null, horario: HORARIO });
  });
});

describe('whatsappLink', () => {
  it('abre el chat con el mensaje ya escrito', () => {
    expect(whatsappLink('529984078307', 'Hola, soy Sofía Martínez. ¿Tienen lugar?')).toBe(
      'https://wa.me/529984078307?text=Hola%2C%20soy%20Sof%C3%ADa%20Mart%C3%ADnez.%20%C2%BFTienen%20lugar%3F',
    );
  });
});
