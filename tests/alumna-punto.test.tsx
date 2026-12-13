import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PuntoMisClases, hayPunto } from '@/components/alumna/espera/punto';

// 6b del dibujo (`e-pto-*`): el aviso del lugar liberado se encoge hacia «Mis clases» y queda un punto mientras la oferta siga
// en pie. El viaje y dónde queda se miden en el navegador (tests/e2e/punto.alumna.ts).
describe('el punto de «Mis clases»', () => {
  it('sale con alguna oferta en pie que ya se avisó, y no mientras el aviso está a la vista', () => {
    const avisada = (c: string) => c === 'a';
    expect(hayPunto(['a'], false, avisada)).toBe(true);
    expect(hayPunto(['b', 'a'], false, avisada)).toBe(true);
    expect(hayPunto(['a'], true, avisada)).toBe(false);
    expect(hayPunto(['b'], false, avisada)).toBe(false);
    expect(hayPunto([], false, avisada)).toBe(false);
  });

  it('8 px en tierra con un aro claro de 3 px; en el servidor no se ve', () => {
    const html = renderToStaticMarkup(<PuntoMisClases donde="barra" />);
    expect(html).toContain('data-punto-mis-clases');
    for (const c of ['size-2', 'rounded-full', 'bg-em', 'shadow-[0_0_0_3px_rgb(178_102_90/0.24)]']) expect(html, c).toContain(c);
    expect(html).toContain('opacity-0');
    expect(html).toContain('aria-hidden="true"');
  });

  it('en la barra, arriba a la derecha del ícono (9 de arriba, 8 del centro); en el menú, al final del renglón o arriba del ícono', () => {
    expect(renderToStaticMarkup(<PuntoMisClases donde="barra" />)).toMatch(/absolute[^"]*top-\[9px\][^"]*left-\[calc\(50%\+8px\)\]/);
    const menu = renderToStaticMarkup(<PuntoMisClases donde="menu" />);
    expect(menu).toContain('ml-auto');
    expect(menu).toContain('mr-1.5');
    expect(menu).toMatch(/max-\[1200px\]:absolute[^"]*max-\[1200px\]:top-2[^"]*max-\[1200px\]:left-\[calc\(50%\+6px\)\]/);
  });
});
