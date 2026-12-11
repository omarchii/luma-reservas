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
  it('sin clases (o sin ficha de coach: la lectura da siete días en cero), lo dice una vez', () => {
    const h = html(SEMANA_VACIA);
    expect(h).toContain('No tienes clases esta semana.');
    expect(h).toContain('>Tu semana<');
    expect(h).not.toContain('0 clases');
    expect(pildoras(h)).toHaveLength(7);
  });
  it('sin el permiso de ver sus clases, nada', () => {
    expect(html(null)).toBe('');
  });
});
