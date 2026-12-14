import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Carrusel } from '@/components/alumna/horario/carrusel';
import { ponerSalida, quitarSalida, salidaDelGesto } from '@/lib/alumna/salidas';

// Regresar deslizando en la app de la alumna (DESIGN_RULES §6, decisión del 2026-12-14): el gesto hace lo mismo que la ✕
// o la flecha de la pantalla que se ve. Cada una se anota al montarse y se quita al irse; sin ninguna, el gesto no hace nada.
describe('las salidas de la pantalla (la ✕ o la flecha que el gesto imita)', () => {
  const celular = { current: () => 'celular' };
  const compu = { current: () => 'compu' };
  const otra = { current: () => 'otra' };

  it('sin ninguna anotada, el gesto no tiene a dónde regresar', () => {
    expect(salidaDelGesto([])).toBeNull();
    expect(salidaDelGesto(quitarSalida([celular], celular))).toBeNull();
  });

  it('la ✕ de celular y la de computadora de la misma página: quitar una deja la otra', () => {
    let s = ponerSalida(ponerSalida([], celular), compu);
    expect(s).toHaveLength(2);
    s = quitarSalida(s, compu);
    expect(salidaDelGesto(s)).toBe(celular);
  });

  it('manda la última que se montó, y anotar la misma dos veces no la repite', () => {
    let s = ponerSalida(ponerSalida([], celular), otra);
    expect(salidaDelGesto(s)).toBe(otra);
    s = ponerSalida(s, celular);
    expect(s).toEqual([otra, celular]);
    expect(salidaDelGesto(s)).toBe(celular);
  });

  it('no cambia la lista que recibe', () => {
    const s = Object.freeze([celular]);
    expect(ponerSalida(s, compu)).toEqual([celular, compu]);
    expect(quitarSalida(s, celular)).toEqual([]);
    expect(s).toEqual([celular]);
  });
});

describe('lo que se desliza de lado en la alumna no empieza el gesto', () => {
  it('el carrusel de paquetes lleva data-desliza', () => {
    expect(renderToStaticMarkup(<Carrusel aria-label="Los paquetes" />)).toContain('data-desliza=""');
  });
});
