import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// La hoja de mentira: deja a la vista lo que haría cada botón (el proyecto prueba en Node, sin navegador).
type Hoja = { onConfirm: () => void; onCancel: () => void };
const laHoja = vi.hoisted(() => ({ de: null as Hoja | null }));
vi.mock('@/components/kit/confirm-dialog', () => ({
  ConfirmDialog: (p: Hoja) => {
    laHoja.de = p;
    return null;
  },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

import {
  BotonGuardar,
  CAMBIA_ALGO_PRIMERO,
  GUARDAR_ATTR,
  PreguntaAlSalir,
  botonGuarda,
  botonGuardarDe,
  destinoAlSalir,
  escucharSalida,
  focoTrasPregunta,
  pedirSalir,
  registrarSalida,
  salirSinGuardar,
  textoGuardar,
} from '@/components/kit/guardar';

const AQUI = 'http://localhost:3000/panel/estudio';
const clic = (o: Partial<Parameters<typeof destinoAlSalir>[0]> = {}) => ({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, ...o });
const enlace = (href: string) => ({ href: new URL(href, AQUI).href, target: null, download: false });

describe('lo que dice el botón de guardar', () => {
  it('sin cambios pide cambiar algo; con cambios guarda; guardando espera', () => {
    expect(textoGuardar({ cambios: false, guardando: false })).toBe(CAMBIA_ALGO_PRIMERO);
    expect(CAMBIA_ALGO_PRIMERO).toBe('Cambia algo primero');
    expect(textoGuardar({ cambios: true, guardando: false })).toBe('Guardar');
    expect(textoGuardar({ cambios: true, guardando: true })).toBe('Guardando…');
    // Mi perfil «manda» en vez de guardar (p5-linea.js:236).
    expect(textoGuardar({ cambios: true, guardando: false, texto: 'Mandar a revisión', textoGuardando: 'Mandando…' })).toBe('Mandar a revisión');
    expect(textoGuardar({ cambios: true, guardando: true, texto: 'Mandar a revisión', textoGuardando: 'Mandando…' })).toBe('Mandando…');
  });

  it('es el submit de la pantalla, apagado sin cambios y sin «Descartar»', () => {
    const sin = renderToStaticMarkup(<BotonGuardar cambios={false} guardando={false} />);
    expect(sin).toContain('type="submit"');
    expect(sin).toContain('disabled');
    expect(sin).toContain('data-guardar');
    expect(sin).toContain(CAMBIA_ALGO_PRIMERO);
    expect(sin).not.toContain('Descartar');
    const con = renderToStaticMarkup(<BotonGuardar cambios guardando={false} />);
    expect(con).not.toMatch(/\sdisabled(=""|\s|>)/);
    expect(renderToStaticMarkup(<BotonGuardar cambios guardando={false} apagado />)).toContain('disabled');
  });
});

describe('salir con cambios sin guardar', () => {
  it('un enlace a otra pantalla del panel pregunta y da a dónde ir', () => {
    expect(destinoAlSalir(clic(), enlace('/panel/equipo'), AQUI)).toBe('/panel/equipo');
    expect(destinoAlSalir(clic(), enlace('/panel/estudio?x=1'), AQUI)).toBe('/panel/estudio?x=1');
  });

  it('lo que no cambia de pantalla o abre otra pestaña no pregunta', () => {
    expect(destinoAlSalir(clic(), enlace('/panel/estudio#contacto'), AQUI)).toBeNull();
    expect(destinoAlSalir(clic(), enlace('https://lumapilates.mx'), AQUI)).toBeNull();
    expect(destinoAlSalir(clic({ ctrlKey: true }), enlace('/panel/equipo'), AQUI)).toBeNull();
  });
});

describe('la ✕ y el gesto de regresar piden salir (la misma hoja que un enlace)', () => {
  it('sin cambios registrados no pregunta: quien llama sale', () => {
    const salir = vi.fn();
    expect(pedirSalir(salir)).toBe(false);
    expect(salir).not.toHaveBeenCalled();
  });

  it('con cambios abre la pregunta de la pantalla y sale solo si confirman', () => {
    const pregunta = vi.fn();
    const quitar = registrarSalida(pregunta);
    const salir = vi.fn();
    expect(pedirSalir(salir)).toBe(true);
    expect(pregunta).toHaveBeenCalledWith(salir, undefined); // la ✕ y el gesto no dicen a dónde vuelve el foco
    expect(salir).not.toHaveBeenCalled(); // corre cuando tocan «Salir sin guardar»
    quitar();
    expect(pedirSalir(vi.fn())).toBe(false);
  });

  it('el buscador dice a dónde vuelve el foco al cerrar la hoja; la ✕ y el gesto no', () => {
    const pregunta = vi.fn();
    const quitar = registrarSalida(pregunta);
    const salir = vi.fn();
    const boton = {} as HTMLElement;
    expect(pedirSalir(salir, boton)).toBe(true);
    expect(pregunta).toHaveBeenLastCalledWith(salir, boton);
    pedirSalir(salir);
    expect(pregunta.mock.lastCall?.[1]).toBeUndefined();
    quitar();
  });

  it('quitar una pregunta vieja no quita la de la pantalla nueva', () => {
    const quitarVieja = registrarSalida(vi.fn());
    const nueva = vi.fn();
    const quitarNueva = registrarSalida(nueva);
    quitarVieja();
    expect(pedirSalir(vi.fn())).toBe(true);
    expect(nueva).toHaveBeenCalledOnce();
    quitarNueva();
  });
});

describe('`alSalir`: la pantalla sabe que se sale en cuanto lo confirman', () => {
  it('se llama al confirmar, no al cancelar', () => {
    const alSalir = vi.fn();
    renderToStaticMarkup(<PreguntaAlSalir cambios alSalir={alSalir} />);
    laHoja.de!.onCancel();
    expect(alSalir).not.toHaveBeenCalled();
    laHoja.de!.onConfirm();
    expect(alSalir).toHaveBeenCalledOnce();
  });

  it('antes de salir: la otra pantalla puede tardar, y lo que conteste mientras tanto ya lo encuentra puesto', () => {
    const orden: string[] = [];
    salirSinGuardar(
      () => orden.push('sale'),
      () => orden.push('avisa'),
    );
    expect(orden).toEqual(['avisa', 'sale']);
  });

  it('sin ella sale igual', () => {
    const salir = vi.fn();
    salirSinGuardar(salir);
    expect(salir).toHaveBeenCalledOnce();
    renderToStaticMarkup(<PreguntaAlSalir cambios />);
    expect(() => laHoja.de!.onConfirm()).not.toThrow();
  });
});

describe('el foco cuando se va la hoja «¿Salir sin guardar?»', () => {
  const body = { closest: () => null };
  const enLaHoja = { closest: (s: string) => (s === '[role="alertdialog"]' ? {} : null) };
  const enLaPagina = { closest: () => null };
  const boton = { isConnected: true } as HTMLElement;
  const foco = (activo: unknown, confirmada: boolean, volver: HTMLElement | null = null) => focoTrasPregunta({ activeElement: activo, body } as never, confirmada, volver);

  it('si la persona se queda, donde estaba o a `volverA`', () => {
    for (const activo of [enLaHoja, enLaPagina, body, null]) {
      expect(foco(activo, false)).toBe(true);
      expect(foco(activo, false, boton)).toBe(boton);
      expect(foco(activo, false, { isConnected: false } as HTMLElement)).toBe(true);
    }
  });

  it('al confirmar una salida que no movió el foco (ir a otra pantalla), igual que siempre', () => {
    for (const activo of [enLaHoja, body, null]) {
      expect(foco(activo, true)).toBe(true);
      expect(foco(activo, true, boton)).toBe(boton);
    }
  });

  it('al confirmar una salida que ya dejó el foco en otro lado (cerrar una hija), no se lo quita', () => {
    expect(foco(enLaPagina, true)).toBe(false);
    expect(foco(enLaPagina, true, boton)).toBe(false);
  });
});

// Los escuchas de PreguntaAlSalir (escucharSalida), con un document y un window de mentira: el proyecto prueba en Node
// sin DOM (las pantallas enteras van en Playwright). La hoja es `abrir`/`hojaAbierta`; «Salir sin guardar» es llamar
// a lo que recibió `abrir`, y «Cancelar» es cerrarla sin llamarlo (así lo hace el componente).

/** Un EventTarget mínimo que, como el de verdad, sigue con los demás escuchas del mismo nodo tras stopPropagation. */
function nodo() {
  const escuchas: { tipo: string; fn: (e: unknown) => void; captura: boolean }[] = [];
  return {
    escuchas,
    addEventListener: (tipo: string, fn: unknown, captura?: unknown) => {
      escuchas.push({ tipo, fn: fn as (e: unknown) => void, captura: !!captura });
    },
    removeEventListener: (tipo: string, fn: unknown, captura?: unknown) => {
      const i = escuchas.findIndex((x) => x.tipo === tipo && x.fn === fn && x.captura === !!captura);
      if (i >= 0) escuchas.splice(i, 1);
    },
    lanzar(tipo: string, e: { inmediato?: boolean; [k: string]: unknown }) {
      for (const x of [...escuchas]) {
        if (x.tipo !== tipo) continue;
        x.fn(e);
        if (e.inmediato) break;
      }
    },
  };
}

function clicEnEnlace(href: string) {
  const a = { href: new URL(href, AQUI).href, getAttribute: () => null, hasAttribute: () => false };
  const e = {
    target: { closest: (sel: string) => (sel === 'a[href]' ? a : null) },
    ...clic(),
    inmediato: false,
    preventDefault() {
      e.defaultPrevented = true;
    },
    stopPropagation: vi.fn(),
    stopImmediatePropagation() {
      e.inmediato = true;
    },
  };
  return e;
}

const ctrlS = () => ({ key: 's', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, isComposing: false, preventDefault: vi.fn() });

/** El formulario con su BotonGuardar; `requestSubmit` deja el botón guardando (aria-disabled y aria-busy), como al tocarlo. */
function formulario(boton: Record<string, string> = {}) {
  const attrs = new Map<string, string>([[GUARDAR_ATTR, ''], ...Object.entries(boton)]);
  const b = { hasAttribute: (n: string) => attrs.has(n), getAttribute: (n: string) => attrs.get(n) ?? null };
  const f = {
    elements: [{ hasAttribute: () => false, getAttribute: () => null }, b],
    requestSubmit: vi.fn(() => {
      attrs.set('aria-disabled', 'true');
      attrs.set('aria-busy', 'true');
    }),
  };
  return { f, b, attrs };
}

/** Una PreguntaAlSalir con cambios: sus escuchas y su hoja. */
function pantalla(o: { doc?: ReturnType<typeof nodo>; win?: ReturnType<typeof nodo>; form?: ReturnType<typeof formulario>['f'] } = {}) {
  const doc = o.doc ?? nodo();
  const win = o.win ?? nodo();
  const ir = vi.fn();
  let hoja: (() => void) | null = null;
  const abrir = vi.fn((s: () => void) => {
    hoja = s;
  });
  const quitar = escucharSalida({ doc, win, aqui: () => AQUI, ir, abrir, hojaAbierta: () => hoja !== null, dialogoAbierto: () => false, form: { current: o.form ?? null } });
  return {
    doc,
    win,
    ir,
    abrir,
    quitar,
    abierta: () => hoja !== null,
    salirSinGuardar: () => {
      const s = hoja;
      hoja = null;
      s?.();
    },
    cancelar: () => {
      hoja = null;
    },
  };
}

describe('PreguntaAlSalir: los escuchas de la pantalla con cambios', () => {
  it('tocar un enlace abre UNA hoja y no navega; «Salir sin guardar» lleva al destino', () => {
    const p = pantalla();
    const e = clicEnEnlace('/panel/equipo');
    p.doc.lanzar('click', e);
    expect(e.defaultPrevented).toBe(true);
    expect(p.abrir).toHaveBeenCalledOnce();
    expect(p.ir).not.toHaveBeenCalled();
    p.salirSinGuardar();
    expect(p.ir).toHaveBeenCalledExactlyOnceWith('/panel/equipo');
    p.quitar();
  });

  it('«Cancelar» no navega y el siguiente enlace vuelve a preguntar', () => {
    const p = pantalla();
    p.doc.lanzar('click', clicEnEnlace('/panel/equipo'));
    p.cancelar();
    expect(p.ir).not.toHaveBeenCalled();
    p.doc.lanzar('click', clicEnEnlace('/panel/clases'));
    expect(p.abrir).toHaveBeenCalledTimes(2);
    p.salirSinGuardar();
    expect(p.ir).toHaveBeenCalledExactlyOnceWith('/panel/clases');
    p.quitar();
  });

  it('un enlace que no sale de la pantalla no pregunta', () => {
    const p = pantalla();
    const e = clicEnEnlace('/panel/estudio#contacto');
    p.doc.lanzar('click', e);
    expect(e.defaultPrevented).toBe(false);
    expect(p.abrir).not.toHaveBeenCalled();
    p.quitar();
  });

  it('con dos a la vez en el mismo document (Cuenta trae dos), un enlace abre una sola hoja', () => {
    const doc = nodo();
    const win = nodo();
    const una = pantalla({ doc, win });
    const otra = pantalla({ doc, win });
    doc.lanzar('click', clicEnEnlace('/panel/equipo'));
    expect(una.abrir.mock.calls.length + otra.abrir.mock.calls.length).toBe(1);
    una.quitar();
    otra.quitar();
  });

  it('con la hoja abierta, la ✕ o el gesto (pedirSalir) no la pisan: «Salir sin guardar» va a donde iba', () => {
    const p = pantalla();
    p.doc.lanzar('click', clicEnEnlace('/panel/equipo'));
    const otraSalida = vi.fn();
    expect(pedirSalir(otraSalida)).toBe(true); // hay cambios: quien llama no sale solo
    expect(p.abrir).toHaveBeenCalledOnce();
    p.salirSinGuardar();
    expect(p.ir).toHaveBeenCalledExactlyOnceWith('/panel/equipo');
    expect(otraSalida).not.toHaveBeenCalled();
    p.quitar();
  });

  it('pedirSalir del buscador abre la hoja con a dónde vuelve el foco', () => {
    const p = pantalla();
    const boton = {} as HTMLElement;
    const salir = vi.fn();
    expect(pedirSalir(salir, boton)).toBe(true);
    expect(p.abrir).toHaveBeenCalledExactlyOnceWith(salir, boton);
    p.salirSinGuardar();
    expect(salir).toHaveBeenCalledOnce();
    p.quitar();
  });

  it('con la hoja abierta, otro enlace tampoco la pisa', () => {
    const p = pantalla();
    p.doc.lanzar('click', clicEnEnlace('/panel/equipo'));
    p.doc.lanzar('click', clicEnEnlace('/panel/clases'));
    expect(p.abrir).toHaveBeenCalledOnce();
    p.salirSinGuardar();
    expect(p.ir).toHaveBeenCalledExactlyOnceWith('/panel/equipo');
    p.quitar();
  });

  it('al desmontar se quitan los escuchas y la pregunta', () => {
    const p = pantalla();
    expect(p.doc.escuchas).toHaveLength(1);
    expect(p.win.escuchas).toHaveLength(1);
    p.quitar();
    expect(p.doc.escuchas).toHaveLength(0);
    expect(p.win.escuchas).toHaveLength(0);
    expect(pedirSalir(vi.fn())).toBe(false);
  });
});

describe('Ctrl S sigue las reglas del botón de guardar', () => {
  it('con el botón listo, lo toca (requestSubmit con el botón) y le quita el atajo al navegador', () => {
    const { f, b } = formulario();
    const p = pantalla({ form: f });
    const e = ctrlS();
    p.win.lanzar('keydown', e);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(f.requestSubmit).toHaveBeenCalledExactlyOnceWith(b);
    p.quitar();
  });

  it('dos Ctrl S seguidos guardan una vez (el segundo encuentra el botón guardando)', () => {
    const { f } = formulario();
    const p = pantalla({ form: f });
    p.win.lanzar('keydown', ctrlS());
    p.win.lanzar('keydown', ctrlS());
    expect(f.requestSubmit).toHaveBeenCalledOnce();
    p.quitar();
  });

  it('con el botón apagado (`apagado` o sin cambios) no guarda', () => {
    const { f } = formulario({ disabled: '' });
    const p = pantalla({ form: f });
    const e = ctrlS();
    p.win.lanzar('keydown', e);
    expect(e.preventDefault).toHaveBeenCalled(); // tampoco descarga la página
    expect(f.requestSubmit).not.toHaveBeenCalled();
    p.quitar();
  });

  it('con la hoja «¿Salir sin guardar?» abierta no guarda', () => {
    const { f } = formulario();
    const p = pantalla({ form: f });
    p.doc.lanzar('click', clicEnEnlace('/panel/equipo'));
    p.win.lanzar('keydown', ctrlS());
    expect(f.requestSubmit).not.toHaveBeenCalled();
    p.quitar();
  });

  it('el botón de guardar: apagado o guardando no guarda', () => {
    const b = (a: Record<string, string>) => ({ hasAttribute: (n: string) => n in a, getAttribute: (n: string) => a[n] ?? null });
    expect(botonGuarda(b({}))).toBe(true);
    expect(botonGuarda(b({ disabled: '' }))).toBe(false);
    expect(botonGuarda(b({ 'aria-disabled': 'true' }))).toBe(false);
    expect(botonGuarda(b({ 'aria-busy': 'true' }))).toBe(false);
    expect(botonGuardarDe(formulario().f)).not.toBeNull();
    expect(botonGuardarDe({ elements: [] })).toBeNull();
  });
});
