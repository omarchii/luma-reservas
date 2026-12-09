import { describe, expect, it } from 'vitest';
import { AVISOS_HREF, PARTES, isActive } from '@/components/shell/nav-items';
import { MAIN_NAV, isCurrent } from '@/lib/alumna/menu';
import { RENGLONES_AJUSTES } from '@/lib/panel/ajustes-registro';
import { bajoRuta } from '@/lib/rutas';

/** Todos los destinos del panel: partes, renglones de Ajustes y Avisos. */
const PANEL = [...PARTES.map((p) => p.href), ...RENGLONES_AJUSTES.map((r) => r.href), AVISOS_HREF];

describe('bajoRuta', () => {
  it('la misma ruta o una hija', () => {
    expect(bajoRuta('/panel/equipo', '/panel/equipo')).toBe(true);
    expect(bajoRuta('/panel/equipo/123', '/panel/equipo')).toBe(true);
    expect(bajoRuta('/panel/equipos', '/panel/equipo')).toBe(false);
  });
  it('la raíz solo exacta', () => {
    expect(bajoRuta('/panel', '/panel', { raiz: true })).toBe(true);
    expect(bajoRuta('/panel/equipo', '/panel', { raiz: true })).toBe(false);
    expect(bajoRuta('/', '/', { raiz: true })).toBe(true);
    expect(bajoRuta('/clase/1', '/', { raiz: true })).toBe(false);
  });
});

/*
 * Las dos reglas como eran antes de juntarlas (copiadas tal cual de `nav-items.ts` y `menu.ts` en 1f8776c).
 * Sirven de testigo: para cualquier ruta, `isActive` e `isCurrent` deben seguir dando lo mismo que daban.
 */
function isActiveAntes(pathname: string, href: string) {
  return pathname === href || (href !== '/panel' && pathname.startsWith(href + '/'));
}
function isCurrentAntes(pathname: string, item: { href: string; also?: string[] }): boolean {
  const under = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  const own = item.href === '/' ? pathname === '/' : under(item.href);
  return own || (item.also ?? []).some(under);
}

/** Rutas para probar: las de los dos menús, sus hijas, sus primas por prefijo y los casos borde. */
const BASES = [...PANEL, ...MAIN_NAV.flatMap((i) => [i.href, ...(i.also ?? [])])];
const RUTAS = [
  '',
  '/',
  '//',
  '/panel/',
  '/Panel',
  '/PANEL/EQUIPO',
  '/panel?x=1',
  '/panel/equipo?tab=2',
  '/panel/equipo#a',
  '/panelx',
  '/clase',
  '/clases',
  '/clase-1',
  '/mis-clases/cambiar/3',
  '/congelar/',
  '/paquetes-de-regalo',
  '/avisos/9',
  ...BASES.flatMap((b) => [b, `${b}/`, `${b}/1`, `${b}/1/2`, `${b}x`, `${b}s`, `${b}-otro`, `${b}?q=1`, b.toUpperCase()]),
];

describe('isActive (panel): lo mismo que antes', () => {
  it('para cada ruta y cada sección del menú', () => {
    for (const href of [...new Set([...PANEL, '/', '/panel/'])]) {
      for (const pathname of RUTAS) {
        expect(isActive(pathname, href), `${pathname} en ${href}`).toBe(isActiveAntes(pathname, href));
      }
    }
  });
  it('casos a mano', () => {
    expect(isActive('/panel', '/panel')).toBe(true);
    expect(isActive('/panel/equipo', '/panel')).toBe(false);
    expect(isActive('/panel/', '/panel')).toBe(false);
    expect(isActive('/panel/equipo', '/panel/equipo')).toBe(true);
    expect(isActive('/panel/equipo/', '/panel/equipo')).toBe(true);
    expect(isActive('/panel/equipo/123', '/panel/equipo')).toBe(true);
    expect(isActive('/panel/equipos', '/panel/equipo')).toBe(false);
    expect(isActive('/panel/equipo?x=1', '/panel/equipo')).toBe(false);
    expect(isActive('/Panel/Equipo', '/panel/equipo')).toBe(false);
  });
});

describe('isCurrent (alumna): lo mismo que antes', () => {
  const items = [...MAIN_NAV, { href: '/panel' }, { href: '/x/', also: ['/y/'] }];
  it('para cada ruta y cada sección del menú', () => {
    for (const item of items) {
      for (const pathname of RUTAS) {
        expect(isCurrent(pathname, item), `${pathname} en ${item.href}`).toBe(isCurrentAntes(pathname, item));
      }
    }
  });
  it('casos a mano', () => {
    const reservar = { href: '/', also: ['/clase'] };
    expect(isCurrent('/', reservar)).toBe(true);
    expect(isCurrent('/clase', reservar)).toBe(true);
    expect(isCurrent('/clase/1', reservar)).toBe(true);
    expect(isCurrent('/clases', reservar)).toBe(false);
    expect(isCurrent('/paquetes', reservar)).toBe(false);
    expect(isCurrent('', reservar)).toBe(false);
    expect(isCurrent('/mis-clases/', { href: '/mis-clases' })).toBe(true);
    expect(isCurrent('/mis-clasesx', { href: '/mis-clases' })).toBe(false);
  });
});
