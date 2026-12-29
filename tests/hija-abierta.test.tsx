import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ ruta: '/panel/clases', busqueda: '', replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useSearchParams: () => new URLSearchParams(nav.busqueda),
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: nav.replace }),
}));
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
  laQueSeVe,
  migasEnPantalla,
  pierdeElFoco,
  useHijaEnPantalla,
  type Dicho,
} from '@/components/shell/hija-abierta';
import { PhoneHeader } from '@/components/shell/top-bars';
import { useRegresar } from '@/components/shell/use-regresar';
import type { PermissionKey } from '@/lib/permissions/catalog';

const migas = [{ etiqueta: 'Clases', href: '/panel/clases?dia=2026-12-09' }, { etiqueta: 'Martes 8 AM' }];
const permisos: ReadonlySet<PermissionKey> = new Set<PermissionKey>(['clases.ver_todas', 'alumnas.ver']);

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
  nav.busqueda = '';
  nav.replace.mockClear();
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
    let dicho: Dicho | null = null;
    return { ver: () => dicho?.hija, dijo: () => dicho !== null, poner: (d: Dicho | null | ((a: Dicho | null) => Dicho | null)) => void (dicho = typeof d === 'function' ? d(dicho) : d) };
  }

  it('al quitarla no queda ninguna; al cambiar, queda la nueva', () => {
    const e = estado();
    const quitarA = anunciarHija(e.poner, { migas, alCerrar: () => {} });
    expect(e.ver()?.migas).toBe(migas);
    quitarA();
    expect(e.dijo()).toBe(false);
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

  it('«ninguna» también se dice, y se quita igual', () => {
    const e = estado();
    const quitar = anunciarHija(e.poner, null);
    expect(e.dijo()).toBe(true);
    expect(e.ver()).toBeNull();
    quitar();
    expect(e.dijo()).toBe(false);
  });
});

describe('la hija provisional: con la dirección basta, desde el HTML del servidor', () => {
  const ID = '3f2c1a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
  const CON_CLASE = `dia=2026-12-10&clase=${ID}`;
  const ESA = 'aria-label="Cerrar y regresar a la pantalla anterior"';
  const CAMPANA = 'aria-label="Avisos, ninguno nuevo"';
  const ven = new Set<PermissionKey>(['clases.ver_todas']);
  /** El HTML del armazón (la cabecera de celular y «dónde estás»), como lo arma el servidor: sin efectos. */
  const html = (perms: ReadonlySet<PermissionKey> = ven) =>
    renderToStaticMarkup(
      <HijaAbiertaProvider permisos={perms}>
        <PhoneHeader unreadCount={0} permissions={perms} />
        <Breadcrumbs permissions={perms} />
      </HijaAbiertaProvider>,
    );

  it('con `&clase=`: la ✕ sin campana en celular y «Clases › La clase» en computadora', () => {
    nav.busqueda = CON_CLASE;
    const h = html();
    expect(h).toContain(ESA);
    expect(h).not.toContain(CAMPANA);
    expect(h).toMatch(/<a [^>]*href="\/panel\/clases\?dia=2026-12-10"[^>]*>Clases<\/a>/);
    expect(h).toMatch(/aria-current="page"[^>]*>La clase</);
    expect(html(new Set<PermissionKey>(['clases.ver_propias']))).toMatch(/>Mis clases<\/a>/);
  });

  it('sin `&clase=`, en la semana, sin permiso o en otra pantalla: igual que siempre', () => {
    const igual = (h: string) => {
      expect(h).toContain(CAMPANA);
      expect(h).not.toContain(ESA);
      expect(h).not.toContain('Dónde estás');
    };
    nav.busqueda = 'dia=2026-12-10';
    igual(html());
    nav.busqueda = `${CON_CLASE}&vista=semana`;
    igual(html());
    nav.busqueda = CON_CLASE;
    igual(html(new Set()));
    nav.ruta = '/panel';
    igual(html());
  });

  it('la ✕ de la provisional lleva al día con `replace` (Atrás no vuelve a abrir la clase)', () => {
    nav.busqueda = CON_CLASE;
    let regresar = () => {};
    function Equis() {
      // eslint-disable-next-line react-hooks/globals -- sin DOM no hay clic: la prueba saca la función del pintado.
      regresar = useRegresar();
      return null;
    }
    renderToStaticMarkup(<HijaAbiertaProvider permisos={ven}><Equis /></HijaAbiertaProvider>);
    regresar();
    expect(nav.replace).toHaveBeenCalledExactlyOnceWith('/panel/clases?dia=2026-12-10', { scroll: false });
  });

  it('manda lo que dice la pantalla: su hija, o «ninguna» (una clase que no ve); callada, la de la dirección', () => {
    const provisional = { migas, alCerrar: () => {} };
    const suya = { migas: [migas[0], { etiqueta: 'Martes 7 PM' }], alCerrar: () => {} };
    expect(laQueSeVe(null, provisional)).toBe(provisional);
    expect(laQueSeVe({ hija: suya }, provisional)).toBe(suya);
    expect(laQueSeVe({ hija: null }, provisional)).toBeNull();
    expect(laQueSeVe(null, null)).toBeNull();
  });

  it('el foco solo se acomoda si de verdad se cerró una; si la pantalla dijo que esa clase no se abre, no se toca', () => {
    const p = { migas, alCerrar: () => {} };
    expect(pierdeElFoco({ habia: true, eraSuya: true, hija: null, provisional: null })).toBe(true); // se cerró: la dirección ya no la trae
    expect(pierdeElFoco({ habia: true, eraSuya: false, hija: null, provisional: p })).toBe(false); // sigue en la dirección: no la ve
    expect(pierdeElFoco({ habia: false, eraSuya: false, hija: null, provisional: null })).toBe(false);
    expect(pierdeElFoco({ habia: true, eraSuya: true, hija: p, provisional: p })).toBe(false);
  });

  it('si la pantalla ya la enseñaba y al volver a leer dice que ya no hay, sí se perdió, aunque la dirección la traiga', () => {
    expect(pierdeElFoco({ habia: true, eraSuya: true, hija: null, provisional: { migas, alCerrar: () => {} } })).toBe(true);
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
