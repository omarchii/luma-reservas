import { describe, expect, it } from 'vitest';
import { setting } from '@/db/schema';
import { anclaDe, anclasDe, etiquetaDe, loadPoliticas, politicasTab } from '@/lib/alumna/politicas';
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

describe('el id de cada sección (el índice de computadora)', () => {
  it('sin acentos ni mayúsculas, con guiones', () => {
    expect(anclaDe('Política de Cancelación')).toBe('politica-de-cancelacion');
    expect(anclaDe('Qué Traer a Clase')).toBe('que-traer-a-clase');
    expect(anclaDe('Información que Recopilamos')).toBe('informacion-que-recopilamos');
    expect(anclaDe('  Salud y Seguridad ')).toBe('salud-y-seguridad');
  });

  it('dos títulos que dan lo mismo no chocan, y uno sin letras queda «seccion-N»', () => {
    expect(anclasDe(['Contacto', 'Contácto', 'Contacto', '¿?', 'Contacto-2'])).toEqual(['contacto', 'contacto-2', 'contacto-3', 'seccion-4', 'contacto-2-2']);
  });

  it('dentro de cada texto no se repite ninguno', () => {
    for (const doc of [DEFAULT_LEGAL_TEXTS.terminos, DEFAULT_LEGAL_TEXTS.privacidad]) {
      const ids = doc.secciones.map((s) => anclaDe(s.titulo));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('las palabras antes de los dos puntos (en negritas)', () => {
  it('al inicio de un párrafo o de un punto', () => {
    expect(etiquetaDe('Cancelaciones sin cargo: hasta 6 horas antes del inicio de la clase.')).toEqual({ etiqueta: 'Cancelaciones sin cargo:', resto: 'hasta 6 horas antes del inicio de la clase.' });
    expect(etiquetaDe('No presentarse (no-show): se pierde la clase del paquete')).toEqual({ etiqueta: 'No presentarse (no-show):', resto: 'se pierde la clase del paquete' });
  });

  it('no si hay un punto antes, si es muy largo o si los dos puntos van al final', () => {
    expect(etiquetaDe('LÜMA es un espacio seguro para todas. Esperamos que:')).toBeNull();
    expect(etiquetaDe('Podemos recopilar los siguientes tipos de información:')).toBeNull();
    expect(etiquetaDe('Nos reservamos el derecho de modificar estos términos: en cualquier momento')).toBeNull();
    expect(etiquetaDe('Las reservaciones se realizan a través de nuestra plataforma en línea o por WhatsApp')).toBeNull();
  });

  // Cinco en Términos: «Sin contratos ni renovaciones automáticas:» (Paquetes) también cumple la regla, y el dibujo (`neg()`) también la pone en negritas.
  // Ocho en Privacidad: «Tus Derechos» lleva los nombres de los derechos ARCO con dos puntos (el usuario, 2026-12-08), para que salgan en negritas como en la web de antes.
  it('en los textos de arranque: cinco en Términos y ocho en Privacidad', () => {
    const etiquetas = (doc: typeof DEFAULT_LEGAL_TEXTS.terminos) =>
      doc.secciones
        .flatMap((s) => s.bloques)
        .flatMap((b) => (b.tipo === 'parrafo' ? [b.texto] : b.tipo === 'lista' ? b.items : []))
        .map((t) => etiquetaDe(t)?.etiqueta)
        .filter(Boolean);
    expect(etiquetas(DEFAULT_LEGAL_TEXTS.terminos)).toEqual(['Cancelaciones sin cargo:', 'Cancelaciones con menos de 6 horas:', 'No presentarse (no-show):', 'Llegadas tarde de más de 10 minutos:', 'Sin contratos ni renovaciones automáticas:']);
    expect(etiquetas(DEFAULT_LEGAL_TEXTS.privacidad)).toEqual(['Datos de contacto:', 'Información de reservas:', 'Datos de salud:', 'Datos técnicos:', 'Acceso:', 'Rectificación:', 'Cancelación:', 'Oposición:']);
  });
});
