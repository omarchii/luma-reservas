/*
 * Los ganchos de React en chico, para probar lo que una pantalla hace con el tiempo (sondeos, respuestas, botones) sin DOM:
 * Vitest corre en node y no hay jsdom ni testing-library. El componente se llama como función, con sus `useState`,
 * `useEffect`, etc. de aquí, y se mira el árbol que devuelve: no se pintan sus hijos. Quien lo usa pone
 * `vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }))`.
 * Como React, corre la limpieza y el efecto solo si cambian sus dependencias, y vuelve a pintar tras cada cambio de estado.
 */
type Casilla = { valor?: unknown; deps?: readonly unknown[]; limpia?: (() => void) | void };
type Componente = { pinta: () => unknown; casillas: Casilla[]; i: number; efectos: (() => void)[]; pendiente: boolean; vivo: boolean; arbol: unknown };

let actual: Componente | null = null;
const casilla = (inicial: () => Casilla): Casilla => {
  const c = actual!;
  return (c.casillas[c.i++] ??= inicial());
};
const cambiaron = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));

function vuelveAPintar(c: Componente) {
  if (c.pendiente || !c.vivo) return;
  c.pendiente = true;
  queueMicrotask(() => {
    c.pendiente = false;
    if (c.vivo) pasada(c);
  });
}

function pasada(c: Componente) {
  const antes = actual;
  actual = c;
  c.i = 0;
  c.efectos = [];
  try {
    c.arbol = c.pinta();
  } finally {
    actual = antes;
  }
  for (const e of c.efectos) e();
}

function estado<T>(inicial: T | (() => T)): [T, (v: T | ((antes: T) => T)) => void] {
  const c = actual!;
  const s = casilla(() => ({ valor: typeof inicial === 'function' ? (inicial as () => T)() : inicial }));
  const pon = (v: T | ((antes: T) => T)) => {
    const nuevo = typeof v === 'function' ? (v as (antes: T) => T)(s.valor as T) : v;
    if (Object.is(nuevo, s.valor)) return;
    s.valor = nuevo;
    vuelveAPintar(c);
  };
  return [s.valor as T, pon];
}
function referencia<T>(inicial: T): { current: T } {
  return casilla(() => ({ valor: { current: inicial } })).valor as { current: T };
}
function memoria<T>(f: () => T, deps?: readonly unknown[]): T {
  const s = casilla(() => ({}));
  if (cambiaron(s.deps, deps)) Object.assign(s, { valor: f(), deps });
  return s.valor as T;
}
const funcion = <T>(f: T, deps?: readonly unknown[]): T => memoria(() => f, deps);
function efecto(f: () => void | (() => void), deps?: readonly unknown[]) {
  const s = casilla(() => ({}));
  if (!cambiaron(s.deps, deps)) return;
  actual!.efectos.push(() => {
    s.limpia?.();
    s.deps = deps;
    s.limpia = f();
  });
}
function externo<T>(suscribir: (aviso: () => void) => () => void, leer: () => T): T {
  const c = actual!;
  efecto(() => suscribir(() => vuelveAPintar(c)), [suscribir]);
  return leer();
}

type Mango<T> = ((v: T | null) => void) | { current: T | null } | null | undefined;
function mango<T>(ref: Mango<T>, crear: () => T, deps?: readonly unknown[]) {
  efecto(() => {
    const pon = (v: T | null) => (typeof ref === 'function' ? ref(v) : ref ? void (ref.current = v) : undefined);
    pon(crear());
    return () => pon(null);
  }, deps);
}

export const ganchos = { useState: estado, useRef: referencia, useMemo: memoria, useCallback: funcion, useEffect: efecto, useLayoutEffect: efecto, useSyncExternalStore: externo, useId: () => 'id', useImperativeHandle: mango };

/** ¿Se está pintando dentro de `montar`? Para una prueba que además pinta con `renderToStaticMarkup`, con los ganchos de React. */
export const enMontaje = (): boolean => actual !== null;

/** Monta un componente (una función que lo llama con sus props) y da su árbol de ahora. */
export function montar(pinta: () => unknown) {
  const c: Componente = { pinta, casillas: [], i: 0, efectos: [], pendiente: false, vivo: true, arbol: null };
  pasada(c);
  return {
    get arbol() {
      return c.arbol;
    },
    quitar() {
      c.vivo = false;
      for (const s of c.casillas) s.limpia?.();
    },
  };
}

export type Elemento = { type: unknown; key?: string | null; props: Record<string, unknown> };

/** El primer elemento del árbol que cumple (en `children` y en cualquier otra prop con elementos, como `rail`). */
export function buscar(arbol: unknown, cumple: (e: Elemento) => boolean): Elemento | null {
  if (Array.isArray(arbol)) {
    for (const x of arbol) {
      const r = buscar(x, cumple);
      if (r) return r;
    }
    return null;
  }
  if (!arbol || typeof arbol !== 'object' || !('props' in arbol) || !('type' in arbol)) return null;
  const e = arbol as Elemento;
  if (cumple(e)) return e;
  for (const v of Object.values(e.props ?? {})) {
    const r = v && typeof v === 'object' ? buscar(v, cumple) : null;
    if (r) return r;
  }
  return null;
}
