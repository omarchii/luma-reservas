import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// El historial del navegador, de mentira: cada salto llega después, uno por uno, y lo oyen primero los que se pusieron primero.
function navegador(rutas: string[]) {
  const pasos: { url: string; state: unknown }[] = rutas.map((url) => ({ url, state: { deNext: url } }));
  let i = pasos.length - 1;
  const cola: number[] = [];
  const oyen: ((e: Event) => void)[] = [];
  const history = {
    get state() {
      return pasos[i].state;
    },
    pushState: (state: unknown, _: string, url: string) => {
      pasos.splice(++i, Infinity, { url, state });
    },
    go: (n: number) => void cola.push(n),
    back: () => history.go(-1),
    forward: () => history.go(1),
  };
  const llegaUno = () => {
    const n = cola.shift()!;
    if (!pasos[i + n]) return;
    i += n;
    let sigue = true;
    const e = { stopImmediatePropagation: () => (sigue = false) } as unknown as Event;
    for (const oye of [...oyen]) if (sigue) oye(e);
  };
  return {
    window: { history, location: { get href() { return pasos[i].url; } }, addEventListener: (_: string, f: (e: Event) => void) => void oyen.push(f) },
    history,
    llegaUno,
    llegan: () => {
      for (let n = 0; cola.length; n++) {
        if (n > 50) throw new Error('No se queda quieto.');
        llegaUno();
      }
    },
    estado: (state: unknown) => void (pasos[i].state = state),
    donde: () => [pasos[i].url, i],
    pasos,
  };
}

let sinAtras: typeof import('@/lib/sin-atras');
const next = vi.fn();
const abrir = (rutas: string[]) => {
  const n = navegador(rutas);
  vi.stubGlobal('window', n.window);
  sinAtras.escucharAtras();
  n.window.addEventListener('popstate', next); // Next, después
  return n;
};
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  next.mockClear();
  sinAtras = await import('@/lib/sin-atras');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Atrás no saca mientras trabaja', () => {
  it.each([[[-1]], [[-1, -1]], [[-2]], [[-1, -1, -1]], [[-3, -1]]])('con %j se queda, nadie más se entera y al terminar no sobra ni falta un paso', (saltos) => {
    const n = abrir(['/a', '/b', '/ajustes', '/reportes']);
    const soltar = sinAtras.detenerAtras();
    saltos.forEach((s) => n.history.go(s));
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 4]);
    soltar();
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 3]);
    expect(next).not.toHaveBeenCalled();
    n.history.back();
    n.llegan();
    expect(n.donde()).toEqual(['/ajustes', 2]);
    expect(next).toHaveBeenCalledOnce();
  });

  it.each([1, 2, 3, 4, 5, 6])('si termina a medio regreso (tras %i pasos), también se queda en la suya y Next no ve la de antes', (pasos) => {
    // La misma dirección más atrás: no es ahí.
    const n = abrir(['/reportes', '/ajustes', '/reportes']);
    const soltar = sinAtras.detenerAtras();
    n.history.back();
    n.history.back();
    n.history.back();
    for (let k = 0; k < pasos; k++) n.llegaUno();
    soltar();
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 2]);
    expect(next).not.toHaveBeenCalled();
    n.history.back();
    n.llegan();
    expect(n.donde()).toEqual(['/ajustes', 1]);
    expect(next).toHaveBeenCalledOnce();
  });

  it('soltar y volver a empezar en el acto (otro intento, o React en modo estricto) usa el mismo paso de más', () => {
    const n = abrir(['/ajustes', '/reportes']);
    sinAtras.detenerAtras()();
    const soltar = sinAtras.detenerAtras();
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 2]);
    expect(n.pasos).toHaveLength(3);
    soltar();
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 1]);
  });

  it('en el paso de más conserva el estado de Next', () => {
    const n = abrir(['/reportes']);
    sinAtras.detenerAtras();
    expect(n.history.state).toEqual({ deNext: '/reportes', sinAtras: true });
  });
});

describe('el paso de más que se quedó', () => {
  it('al recargar en él, y con Adelante, se pasa al de verdad', () => {
    const n = navegador(['/ajustes', '/reportes']);
    n.history.pushState({ deNext: '/reportes', sinAtras: true }, '', '/reportes');
    vi.stubGlobal('window', n.window);
    sinAtras.escucharAtras();
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 1]);
    n.history.forward();
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 1]);
  });

  it('si se fue a otra pantalla sin Atrás, no se regresa sola; y al volver, un solo Atrás llega a Reportes', () => {
    const n = abrir(['/ajustes', '/reportes']);
    const soltar = sinAtras.detenerAtras();
    n.history.pushState({}, '', '/otra');
    soltar();
    n.llegan();
    expect(n.donde()).toEqual(['/otra', 3]);
    n.history.back();
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 1]);
    expect(next).toHaveBeenCalledOnce();
  });

  it('si Next le quitó la marca (volvió a leer la página), no saca a nadie ni deja a Atrás detenido', () => {
    const n = abrir(['/ajustes', '/reportes']);
    const soltar = sinAtras.detenerAtras();
    n.estado({ deNext: '/reportes' });
    n.history.back();
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 2]);
    soltar();
    n.llegan();
    expect(n.donde()).toEqual(['/reportes', 2]);
    vi.advanceTimersByTime(1_000);
    n.history.go(-2);
    n.llegan();
    expect(n.donde()).toEqual(['/ajustes', 0]);
    expect(next).toHaveBeenCalledOnce();
  });
});
