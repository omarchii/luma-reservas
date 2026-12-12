import { WifiOff } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';

// El aviso del botón que falló (`.campo-m.e2-err` del dibujo, mas.css y mas-2e.css) y la rueda del botón ocupado
// (`.girando` de mas-2d.css). Dónde cae de verdad junto al botón se mide en el navegador (errores, congelar).

/** Las clases del `<p>` del aviso y las del `<span>` de su texto. */
function partes(html: string) {
  const p = html.match(/^<p[^>]*class="([^"]*)"/)?.[1].split(' ') ?? [];
  const span = html.match(/<\/svg><span class="([^"]*)"/)?.[1].split(' ') ?? null;
  return { p, span };
}

describe('el aviso del botón que falló', () => {
  it('sin internet lleva el círculo con «i», como todos los errores del dibujo (`errE`), no el wifi tachado', () => {
    const html = renderToStaticMarkup(<ASinInternet id="x" />);
    expect(html).toContain('lucide-info');
    expect(html).not.toContain('lucide-wifi-off');
    expect(html).toContain('Parece que no hay internet. Revisa tu conexión y vuelve a intentar.');
  });

  it('Entrar conserva el wifi tachado de su dibujo (2b, `campoM(…, "sinred")`)', () => {
    const html = renderToStaticMarkup(<ASinInternet id="x" icon={WifiOff} />);
    expect(html).toContain('lucide-wifi-off');
    expect(html).not.toContain('lucide-info');
  });

  it('a todo el ancho y a la izquierda, con el texto pegado al ícono (`.e2-err`: ancho 100 %, el texto flex 1)', () => {
    const { p, span } = partes(renderToStaticMarkup(<AButtonError id="x">No pudimos quitar la pausa. Inténtalo de nuevo.</AButtonError>));
    expect(p).toEqual(expect.arrayContaining(['flex', 'w-full', 'text-left', 'gap-1.5']));
    expect(p).not.toContain('justify-center');
    expect(span).toEqual(expect.arrayContaining(['min-w-0', 'flex-1']));
  });

  it('en las hojas que preguntan (`.d2-ca`: quitar la pausa, cancelar, borrar la salud), al centro y el texto a la izquierda', () => {
    const { p, span } = partes(renderToStaticMarkup(<AButtonError id="x" al="centro">Parece que no hay internet.</AButtonError>));
    expect(p).toEqual(expect.arrayContaining(['w-full', 'justify-center', 'text-left']));
    expect(span).toEqual(expect.arrayContaining(['flex-none', 'max-w-[calc(100%-32px)]']));
    expect(span).not.toContain('flex-1');
  });

  it('en Conócete (`.gh-con`), al centro y el texto también al centro', () => {
    const { p, span } = partes(renderToStaticMarkup(<ASinInternet id="x" al="centro-texto" />));
    expect(p).toEqual(expect.arrayContaining(['w-full', 'justify-center', 'text-center']));
    expect(p).not.toContain('text-left');
    expect(span).toEqual(expect.arrayContaining(['flex-none', 'max-w-[calc(100%-28px)]']));
  });

  it('quien lo pone en una rejilla con márgenes puede quitarle el ancho (`.gc-be`: width auto)', () => {
    const { p } = partes(renderToStaticMarkup(<AButtonError id="x" className="w-auto ml-20">Algo</AButtonError>));
    expect(p).toContain('w-auto');
    expect(p).not.toContain('w-full');
  });
});

describe('la rueda del botón ocupado', () => {
  it('un arco abierto de 16 sin pista, que da la vuelta en 0.8 s (2.4 s con «reducir movimiento»), como `.girando`', () => {
    const html = renderToStaticMarkup(<AButton loading>Reservando…</AButton>);
    const rueda = html.match(/<span aria-hidden="true" class="([^"]*)"/)?.[1].split(' ') ?? [];
    expect(rueda).toEqual(expect.arrayContaining(['size-4', 'border-2', 'border-current', 'border-r-transparent', 'animate-spin', '[animation-duration:.8s]', 'motion-reduce:[animation-duration:2.4s]!']));
    // Ni el aro de 20 ni la pista al 30 %.
    expect(rueda.some((c) => /^size-5$|current\/30|border-t-|border-border|motion-reduce:\[animation-duration:1\.4s\]/.test(c))).toBe(false);
  });
});
