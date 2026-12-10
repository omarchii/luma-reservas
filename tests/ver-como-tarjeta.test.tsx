import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/ver-como/actions', () => ({ stopViewAsAction: async () => {} }));

const { VerComoTarjeta } = await import('@/components/shell/ver-como-tarjeta');

describe('«Ver como»: la tarjeta que flota abajo', () => {
  it('dice a quién se ve, con «Volver a mi panel», en la región «Ver como»', () => {
    const html = renderToStaticMarkup(<VerComoTarjeta viewAs={{ name: 'Dani' }} />);
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Ver como"');
    expect(html).toMatch(/Viendo como <b[^>]*>Dani<\/b>/);
    expect(html).toContain('Volver a mi panel');
    // Poco texto (D-54): sin la frase de «Solo puedes mirar» ni la vieja «Salir de esta vista».
    expect(html).not.toContain('Salir de esta vista');
    expect(html).not.toContain('Solo puedes mirar');
  });

  it('cuando terminó solo: la misma tarjeta con «"Ver como" terminó» y el mismo regreso', () => {
    const html = renderToStaticMarkup(<VerComoTarjeta viewAs={{ ended: true }} />);
    expect(html).toContain('«Ver como» terminó');
    expect(html).not.toContain('Viendo como');
    expect(html).toContain('Volver a mi panel');
  });

  it('flota abajo: en el celular sobre la barra (y la tarjeta de Publicar), en computadora al centro', () => {
    const html = renderToStaticMarkup(<VerComoTarjeta viewAs={{ name: 'Dani' }} />);
    expect(html).toContain('fixed');
    expect(html).toContain('bottom-[calc(var(--bottom-h)+0.75rem+var(--float-h))]');
    expect(html).toContain('lg:bottom-6');
    expect(html).toContain('lg:left-1/2');
  });
});
