import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RefObject } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Efecto = { fn: () => void | (() => void); deps: readonly unknown[] | undefined };

/* React de mentira, solo con lo que usan estos ganchos (como tests/hoja-coach.test.tsx): sin DOM ni librería de
   componentes. El efecto se guarda y `montar` lo corre como React: después de pintar, y otra vez solo si cambió algo de
   su lista, limpiando antes el anterior. Las refs y los eventos de efecto duran mientras dura el montaje. */
const h = vi.hoisted(() => ({
  efectos: [] as { fn: () => void | (() => void); deps: readonly unknown[] | undefined }[],
  refs: [] as { current: unknown }[],
  eventos: [] as { fn: (...a: unknown[]) => unknown }[],
  i: 0,
  j: 0,
}));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) => {
    h.efectos.push({ fn, deps });
  },
  useRef: (inicial: unknown) => (h.refs[h.i++] ??= { current: inicial }),
  // Como el de React: devuelve siempre una función que llama a la última que se le dio.
  useEffectEvent: (fn: (...a: unknown[]) => unknown) => {
    const caja = (h.eventos[h.j++] ??= { fn });
    caja.fn = fn;
    return (...a: unknown[]) => caja.fn(...a);
  },
}));

import { useTituloConFoco } from '@/components/alumna/use-titulo-con-foco';
import { VELO } from '@/components/alumna/velo';

function montar(pinta: () => void) {
  h.refs.length = 0;
  h.eventos.length = 0;
  let antes: Efecto | undefined;
  let limpiar: void | (() => void);
  const pintar = () => {
    h.i = 0;
    h.j = 0;
    h.efectos.length = 0;
    pinta();
    expect(h.efectos).toHaveLength(1);
    const ahora = h.efectos[0];
    const prev = antes?.deps;
    const cambio = !prev || !ahora.deps || ahora.deps.length !== prev.length || ahora.deps.some((d, k) => !Object.is(d, prev[k]));
    if (cambio) {
      limpiar?.();
      limpiar = ahora.fn();
    }
    antes = ahora;
  };
  pintar();
  return { pintar, desmontar: () => limpiar?.() };
}

describe('el velo de la alumna, una vez', () => {
  it('es el de siempre, carácter por carácter', () => {
    expect(VELO).toBe(
      'fixed inset-0 z-40 bg-(--a-veil) transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none',
    );
  });
  it('la hoja y la ventana lo usan y ya no lo escriben', () => {
    for (const r of ['sheet.tsx', 'modal.tsx']) {
      const f = readFileSync(join(__dirname, '..', 'src', 'components', 'alumna', r), 'utf8');
      expect(f, r).toContain('<Dialog.Backdrop className={VELO} />');
      expect(f, r).not.toContain('bg-(--a-veil)');
    }
  });
});

describe('el foco al título de las hojas de la alumna (useTituloConFoco)', () => {
  // Un elemento de mentira: lo justo para `instanceof HTMLElement`, `tagName` y `closest('[role="dialog"]')`.
  class ElementoFalso {
    tagName: string;
    enHoja: boolean;
    constructor(tagName: string, enHoja: boolean) {
      this.tagName = tagName;
      this.enHoja = enHoja;
    }
    closest(sel: string) {
      return sel === '[role="dialog"]' && this.enHoja ? this : null;
    }
  }
  const doc = { activeElement: null as unknown };
  let cuadros: Map<number, () => void>;
  const siguienteCuadro = () => {
    const pendientes = [...cuadros.values()];
    cuadros.clear();
    pendientes.forEach((f) => f());
  };
  let focus: ReturnType<typeof vi.fn>;
  let titulo: RefObject<HTMLElement | null>;
  function Escena({ respetarCampo }: { respetarCampo?: boolean }) {
    useTituloConFoco(titulo, respetarCampo === undefined ? undefined : { respetarCampo });
    return null;
  }

  beforeEach(() => {
    cuadros = new Map();
    let n = 0;
    doc.activeElement = null;
    vi.stubGlobal('HTMLElement', ElementoFalso);
    vi.stubGlobal('document', doc);
    vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
      cuadros.set(++n, fn);
      return n;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      cuadros.delete(id);
    });
    focus = vi.fn();
    titulo = { current: { focus } } as unknown as RefObject<HTMLElement | null>;
  });
  afterEach(() => vi.unstubAllGlobals());

  it('enfoca el título al montar y otra vez en el cuadro siguiente', () => {
    montar(() => Escena({}));
    expect(focus).toHaveBeenCalledTimes(1);
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('si se desmonta antes del cuadro siguiente, ya no vuelve a enfocar', () => {
    const e = montar(() => Escena({}));
    e.desmontar();
    expect(cuadros.size).toBe(0);
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(1);
  });
  it('solo al montar: volver a pintar no lo enfoca otra vez', () => {
    const e = montar(() => Escena({}));
    e.pintar();
    e.pintar();
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('sin respetarCampo (Cancelar, Quitar la pausa), enfoca aunque haya un campo con el foco, como antes', () => {
    doc.activeElement = new ElementoFalso('INPUT', true);
    montar(() => Escena({}));
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('con respetarCampo (ASheetHeader), no le quita el foco a un campo de una hoja, ni en el cuadro siguiente', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) {
      focus.mockClear();
      doc.activeElement = new ElementoFalso(tag, true);
      montar(() => Escena({ respetarCampo: true }));
      siguienteCuadro();
      expect(focus, tag).not.toHaveBeenCalled();
    }
  });
  it('con respetarCampo, sí enfoca si el campo está fuera de una hoja o si lo que tiene el foco no es un campo', () => {
    doc.activeElement = new ElementoFalso('INPUT', false);
    montar(() => Escena({ respetarCampo: true }));
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
    focus.mockClear();
    doc.activeElement = new ElementoFalso('BUTTON', true);
    montar(() => Escena({ respetarCampo: true }));
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('con respetarCampo, revisa otra vez en el cuadro siguiente (el campo pudo tomar el foco entre los dos)', () => {
    montar(() => Escena({ respetarCampo: true }));
    expect(focus).toHaveBeenCalledTimes(1);
    doc.activeElement = new ElementoFalso('INPUT', true);
    siguienteCuadro();
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
