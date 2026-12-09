import { describe, expect, it } from 'vitest';
import { PILA_MAX, apilar, hayAnterior, iniciarPila, leerPila } from '@/lib/panel/regresar';
import { escondidaTras } from '@/lib/use-esconder-al-bajar';
import { DISTANCIA, ORILLA, esDeslizarParaRegresar } from '@/lib/use-regresar-deslizando';

describe('la pila de rutas', () => {
  it('empieza con la pantalla en la que entras', () => {
    expect(iniciarPila('/panel/estudio')).toEqual(['/panel/estudio']);
    expect(hayAnterior(iniciarPila('/panel/estudio'))).toBe(false);
  });
  it('ir a otra pantalla la apila; regresar a la anterior la saca', () => {
    let p = iniciarPila('/panel');
    p = apilar(p, '/panel/ajustes');
    p = apilar(p, '/panel/estudio');
    expect(p).toEqual(['/panel', '/panel/ajustes', '/panel/estudio']);
    p = apilar(p, '/panel/ajustes');
    expect(p).toEqual(['/panel', '/panel/ajustes']);
    expect(hayAnterior(p)).toBe(true);
  });
  it('la misma pantalla otra vez no apila', () => {
    expect(apilar(['/panel'], '/panel')).toEqual(['/panel']);
  });
  it('no crece sin fin', () => {
    let p = iniciarPila('/panel/0');
    for (let i = 1; i < 100; i++) p = apilar(p, `/panel/${i}`);
    expect(p).toHaveLength(PILA_MAX);
    expect(p.at(-1)).toBe('/panel/99');
  });
  it('lo guardado que no es una lista de rutas se ignora', () => {
    expect(leerPila(null)).toEqual([]);
    expect(leerPila('{')).toEqual([]);
    expect(leerPila('[1,2]')).toEqual([]);
    expect(leerPila('["/panel","/panel/ajustes"]')).toEqual(['/panel', '/panel/ajustes']);
  });
});

describe('la barra se esconde al bajar', () => {
  it('bajar la esconde; subir la enseña; arriba de todo siempre se ve', () => {
    expect(escondidaTras(100, 140, false)).toBe(true);
    expect(escondidaTras(140, 100, true)).toBe(false);
    expect(escondidaTras(40, 0, true)).toBe(false);
  });
  it('un movimiento chico no la cambia', () => {
    expect(escondidaTras(100, 104, false)).toBe(false);
    expect(escondidaTras(100, 104, true)).toBe(true);
  });
});

describe('deslizar para regresar (DESIGN_RULES §6)', () => {
  it('desde la orilla izquierda, a la derecha y más de lado que de alto', () => {
    expect(esDeslizarParaRegresar({ x: 10, y: 300 }, { x: 10 + DISTANCIA, y: 310 })).toBe(true);
  });
  it('lejos de la orilla, corto o en diagonal, no', () => {
    expect(esDeslizarParaRegresar({ x: ORILLA + 1, y: 300 }, { x: 200, y: 300 })).toBe(false);
    expect(esDeslizarParaRegresar({ x: 10, y: 300 }, { x: 10 + DISTANCIA - 1, y: 300 })).toBe(false);
    expect(esDeslizarParaRegresar({ x: 10, y: 300 }, { x: 110, y: 380 })).toBe(false);
  });
});
