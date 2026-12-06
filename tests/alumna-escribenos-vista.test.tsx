import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EscribenosVista } from '@/components/alumna/escribenos/vista';
import { TOPICS, type Escribenos, type Topic } from '@/lib/alumna/escribenos';

/** Escríbenos ya leído, con o sin lo del estudio (el contacto es de muestra, no el del estudio). */
function vista(contacto: Pick<Escribenos, 'telefono' | 'whatsapp' | 'donde'>, conWhatsapp = true): string {
  const topics: Topic[] = TOPICS.map((t) => ({ ...t, message: 'Hola, soy Sofía. ', whatsappUrl: conWhatsapp ? 'https://wa.me/521234567890?text=Hola' : null, hints: [] }));
  return renderToStaticMarkup(<EscribenosVista e={{ horario: [], ...contacto, topics }} />);
}

const COMPLETO = {
  telefono: { texto: '123 456 7890', url: 'tel:+521234567890' },
  whatsapp: { texto: '123 456 7890', url: 'https://wa.me/521234567890?text=Hola' },
  donde: { lineas: ['Calle 1', 'Ciudad'], mapa: 'https://maps.example/x' },
};

describe('Escríbenos, lo que sale según «Datos del estudio»', () => {
  it('con todo: «¿Prefieres llamar?» y la columna del estudio con sus tres renglones', () => {
    const html = vista(COMPLETO);
    expect(html).toContain('¿Prefieres llamar?');
    expect(html).toContain('href="tel:+521234567890"');
    expect(html).toContain('aria-label="El estudio"');
    expect(html).toContain('Abrir el chat');
    expect(html).toContain('Abrir en Maps');
  });

  it('sin teléfono ni dirección ni WhatsApp: ni «¿Prefieres llamar?» ni la columna', () => {
    const html = vista({ telefono: null, whatsapp: null, donde: null });
    expect(html).not.toContain('¿Prefieres llamar?');
    expect(html).not.toContain('tel:');
    expect(html).not.toContain('aria-label="El estudio"');
    expect(html).not.toContain('estudio-arcos');
  });

  it('solo con WhatsApp: la columna lleva el chat, sin «Llamar» ni «Dónde»', () => {
    const html = vista({ telefono: null, whatsapp: COMPLETO.whatsapp, donde: null });
    expect(html).toContain('Abrir el chat');
    expect(html).not.toContain('Llamar');
    expect(html).not.toContain('Abrir en Maps');
  });

  it('un tema sin nada dentro (sin ligas y sin WhatsApp) va sin botón ni flecha', () => {
    const html = vista({ telefono: null, whatsapp: null, donde: null }, false);
    expect(html).not.toContain('aria-expanded');
    expect(html).toContain('Otra cosa');
    // Con WhatsApp, los cuatro se abren.
    expect(vista(COMPLETO).match(/aria-expanded="false"/g)).toHaveLength(4);
  });
});
