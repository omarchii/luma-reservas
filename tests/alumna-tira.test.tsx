import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DayStrip } from '@/components/alumna/horario/day-strip';
import { LEJOS_PX, esTiraLarga, estaLejos, flechas, mesVisible, pasoDeFlecha, verHoy } from '@/components/alumna/horario/tira';
import { dayParts, type DayView } from '@/lib/alumna/horario';
import { addDays } from '@/lib/booking/time';

const HOY = '2026-12-09';
const dias = (n: number): DayView[] => Array.from({ length: n }, (_, i) => ({ ...dayParts(addDays(HOY, i), HOY), classes: [], mine: false }));
const nada = () => {};

describe('la tira con más de 7 días (D1)', () => {
  it('es larga con más de 7 días', () => {
    expect(esTiraLarga(7)).toBe(false);
    expect(esTiraLarga(8)).toBe(true);
  });

  it('el mes de lo que se ve: el del primer día cuyo centro pasó la orilla (mes6)', () => {
    const b = [
      { centro: 10, mes: 'Diciembre 2026' },
      { centro: 70, mes: 'Diciembre 2026' },
      { centro: 130, mes: 'Enero 2027' },
    ];
    expect(mesVisible(b, 0)).toBe('Diciembre 2026');
    expect(mesVisible(b, 100)).toBe('Enero 2027');
    expect(mesVisible(b, 500)).toBe('Enero 2027');
    expect(mesVisible([], 0)).toBeNull();
  });

  it('«Hoy» sale si el elegido no es el primero o la tira se deslizó más de 24 px', () => {
    expect(LEJOS_PX).toBe(24);
    expect([estaLejos(24), estaLejos(25)]).toEqual([false, true]);
    expect(verHoy({ elegidoEsElPrimero: true, lejos: false })).toBe(false);
    expect(verHoy({ elegidoEsElPrimero: true, lejos: true })).toBe(true);
    expect(verHoy({ elegidoEsElPrimero: false, lejos: false })).toBe(true);
  });

  it('las flechas: la de atrás apagada al principio, la de adelante al final; cada una mueve 60 %', () => {
    expect(flechas({ izquierda: 0, ancho: 300, total: 900 })).toEqual({ atras: false, adelante: true });
    expect(flechas({ izquierda: 300, ancho: 300, total: 900 })).toEqual({ atras: true, adelante: true });
    expect(flechas({ izquierda: 598, ancho: 300, total: 900 })).toEqual({ atras: true, adelante: false });
    expect(pasoDeFlecha(1000)).toBe(600);
  });

  it('con 7 días la tira es la de siempre: sin flechas ni envoltura', () => {
    const html = renderToStaticMarkup(<DayStrip days={dias(7)} selected={HOY} onSelect={nada} />);
    expect(html).toMatch(/^<div role="group" aria-label="Días" class="sticky top-0 z-10 -mx-5 /);
    expect(html).not.toContain('Días que siguen');
    expect(html).not.toContain('mask-image');
    expect(html).toContain('data-mes="Diciembre 2026"');
  });

  it('con 30 días: las flechas (la de atrás apagada al empezar), la máscara y el mes de cada día', () => {
    const html = renderToStaticMarkup(<DayStrip days={dias(30)} selected={HOY} onSelect={nada} />);
    expect(html).toMatch(/<button type="button" aria-label="Días anteriores" disabled=""/);
    expect(html).toContain('aria-label="Días que siguen"');
    expect(html).toContain('lg:[mask-image:linear-gradient(90deg,#000_calc(100%-56px),transparent)]');
    expect(html).toContain('data-mes="Enero 2027"');
  });
});
