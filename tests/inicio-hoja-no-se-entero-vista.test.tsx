import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { NoSeEntero } from '@/lib/equipo/inicio/no-se-entero';

// Las acciones leen la sesión de Next; aquí solo se pinta el boleto.
vi.mock('@/app/panel/inicio/actions', () => ({ noSeEnteroAction: vi.fn(), yaSeEnteroAction: vi.fn() }));
vi.mock('@/app/panel/clases/actions', () => ({}));
vi.mock('@/app/panel/alumnas/actions', () => ({})); // las hojas de Alumnas (`ENTRADAS_ALUMNAS`) traen las suyas

const { BoletoDeLoQuePaso } = await import('@/app/panel/inicio/hoja-no-se-entero');

const AHORA = new Date('2026-12-09T13:52:00Z'); // 8:52 del miércoles 9 en Cancún
const MARY = { id: 'c1', name: 'Mary Tere Canul', short: 'Mary Tere', first: 'Mary Tere', photo: null };
const aviso = (que: NoSeEntero['que'], mas: Partial<NoSeEntero['clase']> = {}): NoSeEntero => ({
  avisoId: 'a1',
  que,
  alumna: { id: 's1', name: 'Natalia', lastName: 'Burgos', phone: null },
  clase: { id: 'k1', localDate: '2026-12-09', time: '19:00', startsAt: AHORA, coach: MARY, movidaDe: null, ...mas },
});
const pinta = (x: NoSeEntero) => renderToStaticMarkup(<BoletoDeLoQuePaso x={x} ahora={AHORA} />).replaceAll('\u00a0', ' ');
/** El renglón bajo la hora: el `p` que sigue al `h3`. */
const renglon = (h: string) => h.match(/<\/h3><(p|div) class="([^"]*)"[^>]*>(.*?)<\/\1>/);

describe('«No se ha enterado»: el renglón bajo la hora tachada (Fable J3, fila 2)', () => {
  it('«Se canceló · con Mary Tere» y «Se canceló su reserva» a 15 px y en carbón, como los demás casos (libre-d.css:202; p1-linea.css:33)', () => {
    for (const [que, texto] of [
      ['clase_cancelada', 'Se canceló · con Mary Tere'],
      ['reserva_cancelada', 'Se canceló su reserva'],
    ] as const) {
      const h = pinta(aviso(que));
      expect(h).toMatch(/<h3 class="[^"]*line-through/);
      expect(h).toContain(texto);
      // El boleto común lo pinta a 14 y en gris («Cancelada» en Clases); en esta hoja, la caja del boleto lo pone a 15 y en carbón.
      expect(h).toMatch(/^<div class="[^"]*\[&amp;_h3\+p\]:text-\[0\.9375rem\][^"]*\[&amp;_h3\+p\]:text-ink[^"]*"><div data-boleto/);
      // Si el renglón parte en dos, el ícono va arriba y no entre los dos renglones (p9-inicio.css:17, 19).
      const caja = h.match(/^<div class="([^"]*)"/)?.[1] ?? '';
      for (const c of ['[&amp;_h3+p]:items-start', '[&amp;_h3+p]:leading-[1.35]', '[&amp;_h3+p&gt;svg]:mt-px']) expect(caja.split(' ')).toContain(c);
      // La caja solo funciona si el boleto común sigue pintando la hora en un `h3` con el renglón en un `p` pegado, con su ícono.
      expect(h).toMatch(/<\/h3><p class="[^"]*\bflex\b[^"]*text-muted-ink[^"]*"><svg /);
    }
  });
  it('«Pasó de las 6:00 PM a las 7:00 PM» ya iba a 15 y en carbón', () => {
    const r = renglon(pinta(aviso('clase_movida', { movidaDe: '18:00' })));
    expect(r?.[2]).toContain('text-[0.9375rem]');
    expect(r?.[2]).not.toContain('text-muted-ink');
    expect(r?.[3]).toContain('Pasó de las 6:00 PM a las 7:00 PM');
  });
});
