import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ ruta: '/panel/clases' }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.ruta, useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
// La campana y el buscador de la barra traen acciones del servidor: aquí no se llaman.
vi.mock('@/app/panel/avisos/actions', () => ({ avisosDeLaCampanaAction: vi.fn(), openNotificationAction: vi.fn(), markAllReadAction: vi.fn() }));
vi.mock('@/components/publish/publish-header', () => ({ PublishReview: () => null }));
vi.mock('@/components/shell/command-palette', () => ({ CommandPalette: () => null }));

import { registrarSalida } from '@/components/kit/guardar';
import { Breadcrumbs } from '@/components/shell/breadcrumbs';
import {
  HOJA_QUE_SE_VA,
  HijaAbiertaProvider,
  alTocarMiga,
  anunciarHija,
  claveDeMigas,
  enfocarAlCerrar,
  esPantallaHija,
  migasEnPantalla,
  useHijaEnPantalla,
  type HijaAbierta,
} from '@/components/shell/hija-abierta';
import { PhoneHeader } from '@/components/shell/top-bars';
import { useRegresar } from '@/components/shell/use-regresar';
import type { PermissionKey } from '@/lib/permissions/catalog';

const migas = [{ etiqueta: 'Clases', href: '/panel/clases?dia=2026-12-09' }, { etiqueta: 'Martes 8 AM' }];
const permisos: ReadonlySet<PermissionKey> = new Set<PermissionKey>();

function Sonda() {
  return <p>{useHijaEnPantalla() ? 'con hija' : 'sin hija'}</p>;
}

const ev = (extra: Partial<{ button: number; ctrlKey: boolean; defaultPrevented: boolean }> = {}) => ({
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
  preventDefault: vi.fn(),
  ...extra,
});

afterEach(() => {
  nav.ruta = '/panel/clases';
});

describe('la hija abierta dentro de una pantalla del menú', () => {
  it('sin hija, las migas de la ruta; con hija, las suyas', () => {
    const deRuta = [{ etiqueta: 'Ajustes', href: '/panel/ajustes' }, { etiqueta: 'Paquetes' }];
    expect(migasEnPantalla(deRuta, null)).toBe(deRuta);
    expect(migasEnPantalla([], { migas, alCerrar: () => {} })).toBe(migas);
  });

  it('en celular, una pantalla del menú con hija se porta como secundaria (la ✕ sin campana)', () => {
    expect(esPantallaHija(true, null)).toBe(false);
    expect(esPantallaHija(true, { migas, alCerrar: () => {} })).toBe(true);
    expect(esPantallaHija(false, null)).toBe(true);
  });

  it('el mismo texto da la misma clave aunque el arreglo sea otro', () => {
    expect(claveDeMigas(migas)).toBe(claveDeMigas(migas.map((m) => ({ ...m }))));
    expect(claveDeMigas(migas)).not.toBe(claveDeMigas([migas[0], { etiqueta: 'Martes 7 PM' }]));
  });

  it('tocar el primer paso cierra la hija; con Ctrl o en otro paso, la liga sigue siendo liga', () => {
    const alCerrar = vi.fn();
    const hija = { migas, alCerrar };
    const simple = ev();
    alTocarMiga(hija, 0)!(simple as never);
    expect(simple.preventDefault).toHaveBeenCalled();
    expect(alCerrar).toHaveBeenCalledTimes(1);
    const conCtrl = ev({ ctrlKey: true });
    alTocarMiga(hija, 0)!(conCtrl as never);
    expect(conCtrl.preventDefault).not.toHaveBeenCalled();
    expect(alCerrar).toHaveBeenCalledTimes(1);
    expect(alTocarMiga(hija, 1)).toBeUndefined();
    expect(alTocarMiga(null, 0)).toBeUndefined();
  });

  it('fuera del armazón no hay hija; dentro, la que tenga', () => {
    expect(renderToStaticMarkup(<Sonda />)).toContain('sin hija');
    expect(renderToStaticMarkup(<HijaAbiertaProvider inicial={{ migas, alCerrar: () => {} }}><Sonda /></HijaAbiertaProvider>)).toContain('con hija');
  });

  it('«dónde estás» en Clases con una clase abierta: «Clases › Martes 8 AM», el primero liga al día', () => {
    const html = renderToStaticMarkup(
      <HijaAbiertaProvider inicial={{ migas, alCerrar: () => {} }}>
        <Breadcrumbs permissions={permisos} />
      </HijaAbiertaProvider>,
    );
    expect(html).toContain('aria-label="Dónde estás"');
    expect(html).toMatch(/<a [^>]*href="\/panel\/clases\?dia=2026-12-09"[^>]*>Clases<\/a>/);
    expect(html).toMatch(/aria-current="page"[^>]*>Martes 8 AM</);
  });

  it('en Clases sin clase abierta no hay «dónde estás» (pantalla del menú, D-55)', () => {
    expect(renderToStaticMarkup(<HijaAbiertaProvider><Breadcrumbs permissions={permisos} /></HijaAbiertaProvider>)).not.toContain('Dónde estás');
  });

  it('la cabecera de celular en una pantalla del menú: sin hija, la campana; con hija, la ✕ (lo que usará Clases)', () => {
    nav.ruta = '/panel/alumnas';
    const ESA = 'aria-label="Cerrar y regresar a la pantalla anterior"';
    const CAMPANA = 'aria-label="Avisos, ninguno nuevo"';
    const sin = renderToStaticMarkup(<HijaAbiertaProvider><PhoneHeader unreadCount={0} permissions={permisos} /></HijaAbiertaProvider>);
    expect(sin).not.toContain(ESA);
    expect(sin).toContain(CAMPANA);
    const con = renderToStaticMarkup(<HijaAbiertaProvider inicial={{ migas, alCerrar: () => {} }}><PhoneHeader unreadCount={0} permissions={permisos} /></HijaAbiertaProvider>);
    expect(con).toContain(ESA);
    expect(con).not.toContain(CAMPANA);
    expect(con).not.toContain('href="/panel"'); // «LÜMA» sin liga
  });
});

describe('cerrar con cambios sin guardar pregunta primero (`PreguntaAlSalir`)', () => {
  it('el primer paso: abre la pregunta y cierra la hija (no empuja su dirección) solo si confirman', () => {
    const pregunta = vi.fn();
    const quitar = registrarSalida(pregunta);
    const alCerrar = vi.fn();
    const e = ev();
    alTocarMiga({ migas, alCerrar }, 0)!(e as never);
    expect(e.preventDefault).toHaveBeenCalled(); // así el escucha de `PreguntaAlSalir` no abre otra ni hace push
    expect(pregunta).toHaveBeenCalledOnce();
    expect(alCerrar).not.toHaveBeenCalled();
    (pregunta.mock.calls[0][0] as () => void)();
    expect(alCerrar).toHaveBeenCalledOnce();
    quitar();
  });

  it('si otro escucha ya detuvo el clic, el primer paso no hace nada más', () => {
    const alCerrar = vi.fn();
    alTocarMiga({ migas, alCerrar }, 0)!(ev({ defaultPrevented: true }) as never);
    expect(alCerrar).not.toHaveBeenCalled();
  });

  it('la ✕ y el gesto (`useRegresar`): con hija llaman `alCerrar`, con cambios después de preguntar', () => {
    const alCerrar = vi.fn();
    let regresar = () => {};
    function Equis() {
      // eslint-disable-next-line react-hooks/globals -- sin DOM no hay clic: la prueba saca la función del pintado.
      regresar = useRegresar();
      return null;
    }
    renderToStaticMarkup(<HijaAbiertaProvider inicial={{ migas, alCerrar }}><Equis /></HijaAbiertaProvider>);
    regresar();
    expect(alCerrar).toHaveBeenCalledTimes(1);
    const pregunta = vi.fn();
    const quitar = registrarSalida(pregunta);
    regresar();
    expect(alCerrar).toHaveBeenCalledTimes(1);
    (pregunta.mock.calls[0][0] as () => void)();
    expect(alCerrar).toHaveBeenCalledTimes(2);
    quitar();
  });
});

describe('avisar y quitar la hija (sin hija fantasma)', () => {
  /** El `setState` del proveedor, de mentira. */
  function estado() {
    let hija: HijaAbierta | null = null;
    return { ver: () => hija, poner: (h: HijaAbierta | null | ((a: HijaAbierta | null) => HijaAbierta | null)) => void (hija = typeof h === 'function' ? h(hija) : h) };
  }

  it('al quitarla no queda ninguna; al cambiar, queda la nueva', () => {
    const e = estado();
    const quitarA = anunciarHija(e.poner, { migas, alCerrar: () => {} });
    expect(e.ver()?.migas).toBe(migas);
    quitarA();
    expect(e.ver()).toBeNull();
    const otras = [migas[0], { etiqueta: 'Martes 7 PM' }];
    anunciarHija(e.poner, { migas: otras, alCerrar: () => {} });
    expect(e.ver()?.migas).toBe(otras);
  });

  it('quitar una vieja no se lleva la que ya puso otra pantalla', () => {
    const e = estado();
    const quitarVieja = anunciarHija(e.poner, { migas, alCerrar: () => {} });
    const nuevas = [{ etiqueta: 'Alumnas', href: '/panel/alumnas' }, { etiqueta: 'Sofía' }];
    anunciarHija(e.poner, { migas: nuevas, alCerrar: () => {} });
    quitarVieja();
    expect(e.ver()?.migas).toBe(nuevas);
  });
});

describe('el foco al cerrar la hija', () => {
  type Nodo = { nombre: string; isConnected: boolean; closest: (s: string) => unknown; focus: () => void };
  /** Un documento de mentira. Un nodo fuera de la página, o escondido, no toma el foco. */
  function pagina() {
    const doc = { activeElement: null as Nodo | null, body: null as Nodo | null, getElementById: (id: string) => (id === 'contenido' ? contenido : null) };
    const nodo = (nombre: string, { enPagina = true, escondido = false, cerrandose = false } = {}): Nodo => {
      const n: Nodo = {
        nombre,
        isConnected: enPagina,
        closest: (s) => (cerrandose && s === HOJA_QUE_SE_VA ? n : null),
        focus: () => {
          if (enPagina && !escondido) doc.activeElement = n;
        },
      };
      return n;
    };
    const contenido = nodo('contenido');
    doc.body = nodo('body');
    doc.activeElement = doc.body;
    return { doc, nodo, cerrar: (abrio: Nodo | null) => enfocarAlCerrar(doc as never, abrio as never), activo: () => doc.activeElement?.nombre };
  }

  it('la ✕ o el primer paso ya no existen: regresa a lo que la abrió', () => {
    const p = pagina();
    p.cerrar(p.nodo('tarjeta'));
    expect(p.activo()).toBe('tarjeta');
  });

  it('si lo que la abrió ya no está o no se ve (o se llegó directo), al contenido', () => {
    for (const abrio of [null, 'fuera', 'escondida'] as const) {
      const p = pagina();
      p.cerrar(abrio && p.nodo(abrio, { enPagina: abrio !== 'fuera', escondido: abrio === 'escondida' }));
      expect(p.activo(), String(abrio)).toBe('contenido');
    }
  });

  it('si la persona ya está en otro control, no se lo quita', () => {
    const p = pagina();
    p.nodo('buscador').focus();
    p.cerrar(p.nodo('tarjeta'));
    expect(p.activo()).toBe('buscador');
  });

  it('una hoja que se está yendo («¿Salir sin guardar?» u otra) no cuenta como otro control', () => {
    expect(HOJA_QUE_SE_VA.split(',')).toEqual(['[role="dialog"][data-closed]', '[role="alertdialog"][data-closed]']);
    const p = pagina();
    p.nodo('salir sin guardar', { cerrandose: true }).focus();
    p.cerrar(p.nodo('tarjeta'));
    expect(p.activo()).toBe('tarjeta');
  });
});
