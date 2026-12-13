import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * «Ver toda» / «Ver menos» de la nota de ella en la hoja de la pausa (celular): abre o cierra deslizando el alto en 250 ms. Al
 * cerrar, `toda` sigue en true hasta que acaba de bajar; un segundo toque en ese rato arrancaba otra bajada encima. Mientras
 * corre una, otro toque no hace nada. Sin DOM en las pruebas: un elemento de mentira que guarda sus animaciones.
 */

vi.mock('server-only', () => ({}));
vi.mock('@/app/panel/pausas/actions', () => ({ pausaAction: vi.fn(), contestarPausaAction: vi.fn() }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));

const { verTodaOMenos } = await import('@/app/panel/inicio/hoja-pausa');

type Falsa = { keyframes: Keyframe[]; onfinish: (() => void) | null; oncancel: (() => void) | null; cancel: () => void; termina: () => void };
let animaciones: Falsa[];
let alto: number;
const el = {
  getBoundingClientRect: () => ({ height: alto }),
  animate: (keyframes: Keyframe[]) => {
    const a: Falsa = {
      keyframes,
      onfinish: null,
      oncancel: null,
      cancel: () => a.oncancel?.(),
      termina: () => a.onfinish?.(),
    };
    animaciones.push(a);
    return a;
  },
} as unknown as HTMLElement;

beforeEach(() => {
  animaciones = [];
  alto = 120;
  vi.stubGlobal('getComputedStyle', () => ({ lineHeight: '20px' }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('«Ver toda» / «Ver menos»: un toque mientras corre el efecto no arranca otro', () => {
  it('«Ver menos» tocado dos veces: una sola bajada, y se corta una vez al terminar', () => {
    const corre = { current: null };
    const setToda = vi.fn();
    verTodaOMenos(el, true, setToda, corre);
    verTodaOMenos(el, true, setToda, corre); // `toda` sigue en true: antes arrancaba otra bajada
    expect(animaciones).toHaveLength(1);
    expect(animaciones[0].keyframes.at(-1)).toMatchObject({ height: '60px' }); // baja a tres renglones
    expect(setToda).not.toHaveBeenCalled();
    animaciones[0].termina();
    expect(setToda).toHaveBeenCalledExactlyOnceWith(false);
    // Ya terminó: el siguiente toque («Ver toda») sí abre.
    verTodaOMenos(el, false, setToda, corre);
    expect(animaciones).toHaveLength(2);
    expect(setToda).toHaveBeenLastCalledWith(true);
  });

  it('«Ver toda» tocado otra vez mientras abre: no empieza a cerrar a medias', () => {
    const corre = { current: null };
    const setToda = vi.fn();
    verTodaOMenos(el, false, setToda, corre);
    expect(setToda).toHaveBeenCalledExactlyOnceWith(true);
    verTodaOMenos(el, true, setToda, corre);
    expect(animaciones).toHaveLength(1);
    expect(setToda).toHaveBeenCalledTimes(1);
    animaciones[0].termina();
    verTodaOMenos(el, true, setToda, corre);
    expect(animaciones).toHaveLength(2);
  });

  it('una animación que se cancela no deja la liga sin responder', () => {
    const corre = { current: null };
    const setToda = vi.fn();
    verTodaOMenos(el, false, setToda, corre);
    animaciones[0].cancel();
    verTodaOMenos(el, true, setToda, corre);
    expect(animaciones).toHaveLength(2);
  });
});
