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
      donde: { lineas: [SEED_SETTINGS.direccion.direccion, 'Cancún'], mapa: SEED_SETTINGS.direccion.enlaceMapa },
      horario: ['Lunes a Sábado · 6AM - 11AM · 5PM - 10PM', 'Domingo · Cerrado'],
    });
  });

  it('sin ajustes, nada', () => {
    expect(studioContactFrom({})).toEqual({ telefono: null, whatsapp: null, correo: null, ciudad: null, donde: null, horario: [] });
  });

  it('«Dónde» (Escríbenos): sin el enlace del mapa, una búsqueda de Google Maps con la dirección guardada', () => {
    const d = SEED_SETTINGS.direccion;
    const { donde } = studioContactFrom({ direccion: { ...d, enlaceMapa: '' } });
    expect(donde?.lineas).toEqual([d.direccion, 'Cancún']);
    expect(donde?.mapa).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${d.direccion}, ${d.cp}, Cancún, Quintana Roo`)}`);
  });

  it('«Dónde» no sale sin la calle, aunque haya ciudad', () => {
    const d = SEED_SETTINGS.direccion;
    expect(studioContactFrom({ direccion: { ...d, direccion: '  ' } }).donde).toBeNull();
    // Sin ciudad, la calle sola.
    expect(studioContactFrom({ direccion: { ...d, ciudad: '' } }).donde?.lineas).toEqual([d.direccion]);
  });

  it('se leen de la base', async () => {
    const db = await createTestDb();
    expect(await loadStudioContact(db)).toEqual({ telefono: null, whatsapp: null, correo: null, ciudad: null, donde: null, horario: [] });
    await db.insert(setting).values([
      { key: 'contacto', value: SEED_SETTINGS.contacto },
      { key: 'horario', value: SEED_SETTINGS.horario },
    ]);
    expect(await loadStudioContact(db)).toMatchObject({ whatsapp: { digits: '529984078307' }, ciudad: null, donde: null, horario: HORARIO });
    await db.insert(setting).values({ key: 'direccion', value: SEED_SETTINGS.direccion });
    expect((await loadStudioContact(db)).donde).toEqual({ lineas: [SEED_SETTINGS.direccion.direccion, 'Cancún'], mapa: SEED_SETTINGS.direccion.enlaceMapa });
  });
});

describe('whatsappLink', () => {
  it('abre el chat con el mensaje ya escrito', () => {
    expect(whatsappLink('529984078307', 'Hola, soy Sofía Martínez. ¿Tienen lugar?')).toBe(
      'https://wa.me/529984078307?text=Hola%2C%20soy%20Sof%C3%ADa%20Mart%C3%ADnez.%20%C2%BFTienen%20lugar%3F',
    );
  });
});
