import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VistaSemana } from '@/app/panel/inicio/semana-coach';
import { SEMANA, SEMANA_LLENA, SEMANA_VACIA, a, semanaDe } from '@/app/panel/muestrario/inicio/datos-clases';
import type { DiaCoach } from '@/lib/equipo/inicio/textos';

const html = (datos: DiaCoach[] | null) => renderToStaticMarkup(<VistaSemana datos={datos} quien="coach" permisos={[]} ahora={a('08:52')} />);
/** Las píldoras: el día, cuántas y si es la de hoy. */
const pildoras = (h: string) => [...h.matchAll(/<span([^>]*data-dia="[^"]*"[^>]*)><span[^>]*>([^<]*)<\/span><b[^>]*>([^<]*)<\/b><\/span>/g)].map(([, at, dia, n]) => [dia, n, at.includes('data-hoy')]);

describe('la semana de la coach (spec 5.9)', () => {
  it('de lunes a domingo, con HOY marcado y «–» sin clases', () => {
    const h = html(SEMANA);
    expect(h).toContain('>Tu semana · 6 clases<');
    expect(h).toContain('role="img"');
    expect(h).toContain('aria-label="Tus clases de la semana"');
    expect(pildoras(h)).toEqual([
      ['LUN', '3', false],
      ['MAR', '–', false],
      ['HOY', '3', true],
      ['JUE', '–', false],
      ['VIE', '–', false],
      ['SÁB', '–', false],
      ['DOM', '–', false],
    ]);
    expect(h).toContain('Das clase el lunes en la tarde y el miércoles en la mañana.');
  });
  it('suma la mañana y la tarde, y con una, en singular', () => {
    expect(pildoras(html(SEMANA_LLENA)).map((p) => p[1])).toEqual(['6', '3', '6', '3', '5', '3', '–']);
    expect(html(semanaDe([[0, 0], [0, 0], [1, 0], [0, 0], [0, 0], [0, 0], [0, 0]]))).toContain('>Tu semana · 1 clase<');
  });
  it('sin clases (o sin ficha de coach: la lectura da siete días en cero), un renglón con el calendario y sin píldoras', () => {
    const h = html(SEMANA_VACIA);
    expect(h).toContain('>Tu semana<');
    expect(h).not.toContain('0 clases');
    expect(pildoras(h)).toHaveLength(0);
    expect(h).not.toContain('role="img"');
    // El ícono en su círculo de 40 y la frase a 12 (`.p9-lin`, p9-inicio.css:47-48), una sola vez.
    expect(h).toMatch(/<div data-vacio="" class="[^"]*gap-3[^"]*"><span aria-hidden="true" class="[^"]*size-10[^"]*"><svg[^>]*lucide-calendar[^>]*>.*?<\/svg><\/span><p class="[^"]*text-\[0\.9375rem\][^"]*">No tienes clases esta semana\.<\/p><\/div>/);
    expect(h.match(/No tienes clases esta semana/g)).toHaveLength(1);
    // El ícono en gris, como la frase (carbón al 75 %).
    expect(h).toMatch(/<span aria-hidden="true" class="[^"]*text-muted-ink[^"]*"><svg[^>]*lucide-calendar/);
    // En celular, su tarjeta con 14 arriba y abajo y 18 a los lados (`.d-tj.p9-lt`); en computadora, a 14 del título (`.p9-lin`, :51).
    expect(h).toMatch(/class="[^"]*max-lg:px-4\.5 max-lg:py-3\.5 lg:-mt-0\.5[^"]*"><div data-vacio/);
  });
  it('en tableta las píldoras llenan el ancho, ovaladas (p9-inicio.css, `.d-sem` de libre-d.css:471); en celular y computadora, hasta 56', () => {
    const rejilla = /<div role="img"[^>]*class="([^"]*)"/.exec(html(SEMANA))![1].split(' ');
    expect(rejilla).toEqual(expect.arrayContaining(['grid-cols-[repeat(7,minmax(0,3.5rem))]', 'min-[600px]:max-lg:grid-cols-[repeat(7,minmax(0,1fr))]']));
  });
  it('en tableta la frase va al centro; el renglón vacío también', () => {
    expect(html(SEMANA)).toMatch(/<p class="[^"]*min-\[600px\]:max-lg:text-center[^"]*">Das clase/);
    expect(html(SEMANA_VACIA)).toMatch(/<div data-vacio="" class="[^"]*min-\[600px\]:max-lg:justify-center/);
  });
  it('sin el permiso de ver sus clases, nada', () => {
    expect(html(null)).toBe('');
  });
});
