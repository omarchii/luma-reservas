import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DayStrip } from '@/components/alumna/horario/day-strip';
import { LEJOS_PX, soloSiete, asomaMedio, cortadoALaIzquierda, destinoDeLaTira, esTiraLarga, estaLejos, flechas, mesVisible, pasoDeFlecha, verHoy } from '@/components/alumna/horario/tira';
import { dayParts, type DayView } from '@/lib/alumna/horario';
import { addDays } from '@/lib/booking/time';

const HOY = '2026-12-09';
const dias = (n: number): DayView[] => Array.from({ length: n }, (_, i) => ({ ...dayParts(addDays(HOY, i), HOY), classes: [], mine: false }));
const nada = () => {};

describe('la tira con más de 7 días (D1)', () => {
  it('es larga con más de 6 botones; en tableta con más de 7 (7 justos: `soloSiete`)', () => {
    expect(esTiraLarga(6)).toBe(false);
    expect(esTiraLarga(7)).toBe(true);
    expect([soloSiete(6), soloSiete(7), soloSiete(8)]).toEqual([false, true, false]);
  });

  it('el mes de arriba: el del día elegido si se ve; si no, el del primer día que ya entró en la tira (bloque 14, B)', () => {
    const b = [
      { izq: -40, der: 10, mes: 'Diciembre 2026' },
      { izq: 20, der: 70, mes: 'Diciembre 2026' },
      { izq: 80, der: 130, mes: 'Enero 2027' },
    ];
    const tira = { izq: 0, der: 300 };
    // El elegido a la vista (más de 4 px dentro), aunque a la izquierda asomen días de otro mes.
    expect(mesVisible({ elegido: b[2], botones: b, tira })).toBe('Enero 2027');
    expect(mesVisible({ elegido: { izq: 296, der: 346, mes: 'Febrero 2027' }, botones: b, tira })).toBe('Diciembre 2026');
    expect(mesVisible({ elegido: { izq: 295, der: 345, mes: 'Febrero 2027' }, botones: b, tira })).toBe('Febrero 2027');
    // Ya no se ve: sigue a la tira, el primer día cuya orilla izquierda está dentro (el rebanado no cuenta).
    expect(mesVisible({ elegido: { izq: -100, der: -50, mes: 'Febrero 2027' }, botones: b, tira })).toBe('Diciembre 2026');
    expect(mesVisible({ elegido: null, botones: b, tira: { izq: 30, der: 300 } })).toBe('Enero 2027');
    expect(mesVisible({ elegido: null, botones: b, tira: { izq: 500, der: 800 } })).toBe('Enero 2027');
    expect(mesVisible({ elegido: null, botones: [], tira })).toBeNull();
  });

  it('el día que asoma: si ya se ve entero no se mueve; si no, con medio día y 8 antes (B6), acotado', () => {
    // Celular a 390: días de 51.7, 8 entre ellos, 20 de relleno.
    const w = 51.7;
    expect(asomaMedio(w)).toBeCloseTo(33.85);
    const base = { ancho: w, vista: 390, rellenoIzq: 20, rellenoDer: 20, asoma: asomaMedio(w), max: 1000 };
    // Al principio, el sexto día se ve entero: no se mueve.
    expect(destinoDeLaTira({ ...base, izq: 20 + 5 * (w + 8), x: 0 })).toBeNull();
    // El séptimo asoma cortado: se trae con medio día del anterior a la vista.
    const septimo = 20 + 6 * (w + 8);
    expect(destinoDeLaTira({ ...base, izq: septimo, x: 0 })).toBeCloseTo(septimo - asomaMedio(w));
    // Deslizada, el que queda bajo el medio día que asoma ya no cuenta como visto.
    expect(destinoDeLaTira({ ...base, izq: 120, x: 100 })).toBeCloseTo(120 - asomaMedio(w));
    expect(destinoDeLaTira({ ...base, izq: 2000, x: 0 })).toBe(1000);
    // Con flechas (computadora): pegado a su relleno de 2.
    expect(destinoDeLaTira({ ...base, rellenoIzq: 2, rellenoDer: 2, asoma: 2, izq: 700, x: 0 })).toBe(698);
  });

  it('el desvanecido de la izquierda en computadora: solo si un día queda rebanado en la orilla', () => {
    const b = [
      { izq: -60, der: -4 },
      { izq: 6, der: 62 },
    ];
    expect(cortadoALaIzquierda(b, 0, 300)).toBe(false);
    expect(cortadoALaIzquierda([{ izq: -30, der: 26 }, ...b], 0, 300)).toBe(true);
    expect(cortadoALaIzquierda([{ izq: -30, der: 26 }], 0, 4)).toBe(false);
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

  it('con 7 botones es larga, pero en tableta caben los 7: sin 7 y medio ni flechas ahí (`data-siete`)', () => {
    const html = renderToStaticMarkup(<DayStrip days={dias(7)} selected={HOY} onSelect={nada} />);
    expect(html).toContain('data-siete="true"');
    expect(html).toContain('aria-label="Días que siguen"');
    expect(html).not.toContain('min-[600px]:basis-[calc((100%-56px)/7.5)]');
    expect(html).not.toContain('min-[600px]:pb-3');
    const ocho = renderToStaticMarkup(<DayStrip days={dias(8)} selected={HOY} onSelect={nada} />);
    expect(ocho).not.toContain('data-siete');
    expect(ocho).toContain('min-[600px]:basis-[calc((100%-56px)/7.5)]');
  });

  it('con 6 botones la tira es la de siempre: sin flechas ni envoltura', () => {
    const html = renderToStaticMarkup(<DayStrip days={dias(6)} selected={HOY} onSelect={nada} />);
    expect(html).toMatch(/^<div role="group" aria-label="Días" class="sticky top-0 z-10 -mx-5 /);
    expect(html).not.toContain('Días que siguen');
    expect(html).not.toContain('mask-image');
    expect(html).toContain('data-mes="Diciembre 2026"');
  });

  it('con 30 días: las flechas (la de atrás apagada al empezar), los desvanecidos de las orillas y el mes de cada día', () => {
    const html = renderToStaticMarkup(<DayStrip days={dias(30)} selected={HOY} onSelect={nada} />);
    expect(html).toMatch(/<button type="button" data-tira-flecha="true" aria-label="Días anteriores" disabled=""/);
    expect(html).toContain('aria-label="Días que siguen"');
    expect(html).not.toContain('mask-image');
    expect(html).toContain('data-tira-orilla="izq"');
    expect(html).toContain('data-tira-orilla="der"');
    expect(html).toContain('data-mes="Enero 2027"');
  });
});
