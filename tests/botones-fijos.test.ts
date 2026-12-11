import { describe, expect, it } from 'vitest';
import { medirBotones, vigilarHoja, type Medidas } from '@/lib/panel/botones-fijos';
import { pxDelTeclado } from '@/lib/panel/teclado';

const ABAJO = 28;
/** Sin fijar: los 28 de abajo los pone la hoja. */
const suelta = (m: Partial<Medidas>): Medidas => ({ contenido: 700, visible: 620, teclado: 0, botones: 46, rellenoBotones: 0, rellenoHoja: ABAJO, abajo: ABAJO, ...m });

describe('los botones de la hoja, fijos solo cuando no cabe', () => {
  it('si la hoja cabe entera, no se fijan (también con la fracción de píxel que redondea el navegador)', () => {
    expect(medirBotones(suelta({ contenido: 500, visible: 500 }))).toBe(0);
    expect(medirBotones(suelta({ contenido: 501, visible: 500 }))).toBe(0);
  });
  it('si se corta, aunque sea por 2 o 3 px, se fijan y dicen cuánto tapan', () => {
    expect(medirBotones(suelta({ contenido: 503, visible: 500 }))).toBe(74);
    expect(medirBotones(suelta({}))).toBe(74);
  });
  it('sin botones (o con un campo entre ellos), nunca', () => {
    expect(medirBotones(suelta({ botones: 0 }))).toBe(0);
  });
  it('con el teclado encima de la hoja, que no la encoge, tampoco tapan casi la mitad de lo que queda', () => {
    expect(medirBotones(suelta({ botones: 106 }))).toBe(134);
    expect(medirBotones(suelta({ botones: 106, teclado: 336 }))).toBe(0);
  });
  it('ya fijos, con la orilla de abajo del iPhone (34), cuentan igual: no se sueltan ni se fijan de más', () => {
    const fija = (m: Partial<Medidas>) => suelta({ rellenoBotones: ABAJO + 34, rellenoHoja: 0, ...m });
    // Mide 34 más que suelta, y lo que tapan los incluye.
    expect(medirBotones(fija({ contenido: 734 }))).toBe(108);
    // La hoja se achicó y ya cabe: se sueltan, aunque los 34 la hagan medir más.
    expect(medirBotones(fija({ contenido: 634, visible: 620 }))).toBe(0);
  });
});

describe('el teclado del celular', () => {
  const con = (innerHeight: number, v: { height: number; scale: number } | null) => ({ innerHeight, visualViewport: v }) as unknown as Window;
  it('lo que tapa sale de `visualViewport`; sin él, con la barra del navegador o con la pantalla ampliada, nada', () => {
    expect(pxDelTeclado(con(844, { height: 508, scale: 1 }))).toBe(336);
    expect(pxDelTeclado(con(844, { height: 790, scale: 1 }))).toBe(0);
    expect(pxDelTeclado(con(844, { height: 422, scale: 2 }))).toBe(0);
    expect(pxDelTeclado(con(844, null))).toBe(0);
  });
});

describe('la hoja se vuelve a medir', () => {
  /** Una ventana de mentira: lo que se observa y quién escucha. */
  const ventana = (conViewport: boolean) => {
    const visto = new Set<unknown>();
    const escuchas = new Set<() => void>();
    const avisos: (() => void)[] = [];
    class ResizeObserver {
      constructor(f: () => void) {
        avisos.push(f);
      }
      observe = (x: unknown) => void visto.add(x);
      disconnect = () => visto.clear();
    }
    const visualViewport = { addEventListener: (_: string, f: () => void) => void escuchas.add(f), removeEventListener: (_: string, f: () => void) => void escuchas.delete(f) };
    return { w: { ResizeObserver, visualViewport: conViewport ? visualViewport : null } as unknown as Window & typeof globalThis, visto, escuchas, avisos };
  };
  it('al cambiar de tamaño y al abrir o cerrar el teclado; al cerrar la hoja se suelta todo', () => {
    const { w, visto, escuchas, avisos } = ventana(true);
    let veces = 0;
    const [zona, cuerpo] = [{}, {}] as Element[];
    const soltar = vigilarHoja([zona, cuerpo], () => veces++, w);
    expect([...visto]).toEqual([zona, cuerpo]);
    avisos[0]();
    for (const f of escuchas) f();
    expect(veces).toBe(2);
    soltar();
    expect(visto.size + escuchas.size).toBe(0);
  });
  it('sin `visualViewport`, solo el tamaño', () => {
    const { w, visto } = ventana(false);
    const soltar = vigilarHoja([{} as Element], () => undefined, w);
    expect(visto.size).toBe(1);
    expect(soltar).not.toThrow();
  });
});
