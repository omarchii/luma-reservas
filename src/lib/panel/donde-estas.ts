import { PARTES, esDelMenu, partesDe } from '@/components/shell/nav-items';
import { bajoRuta } from '@/lib/rutas';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { PUESTOS_HREF, esPaginaDePuesto, permisosHref } from '@/lib/puestos/direccion';
import { ajusteDe } from './ajustes-registro';
import { DATO_DE, veReporte, type ParteDeReportes } from './reportes/acceso';

export type Miga = { etiqueta: string; href?: string };

/** Nombre genérico de cada hija, por si la página no pone el suyo con `<CrumbName>`. */
export const NOMBRES_DE_HIJAS: Record<string, Record<string, string>> = {
  '/panel/equipo': { nueva: 'Agregar al equipo', solicitudes: 'Solicitud', '*': 'Ficha' },
  '/panel/usuarios': { nueva: 'Agregar persona', '*': 'Persona' },
  '/panel/usuarios/puestos': { nuevo: 'Puesto nuevo', '*': 'Puesto' },
  '/panel/reportes': { clases: 'Clases', alumnas: 'Alumnas', paquetes: 'Paquetes' },
};

const AJUSTES: Miga = { etiqueta: 'Ajustes', href: '/panel/ajustes' };
const POR_REVISAR = '/panel/por-revisar';

function hija(base: string, resto: string[], nombre: string | undefined, porDefecto: string): Miga {
  const fijos = NOMBRES_DE_HIJAS[base] ?? {};
  return { etiqueta: nombre ?? fijos[resto[0]] ?? fijos['*'] ?? porDefecto };
}

const resto = (pathname: string, base: string) => pathname.slice(base.length + 1).split('/').filter(Boolean);

/**
 * «Dónde estás» (D-55): toda pantalla que no se abre desde el menú; las de Ajustes empiezan con «Ajustes ›».
 * `nombre` es el de lo que muestra la pantalla (la coach, la persona). Avisos y las pantallas del menú no llevan.
 */
export function migasDe(pathname: string, nombre?: string): Miga[] {
  if (esDelMenu(pathname)) return [];
  // «Por revisar» se abre desde el aviso de «Te esperan»: es hija del Inicio (DIBUJO-q §4.11). `/panel` no entra en la
  // búsqueda de abajo (todas las rutas del panel están bajo él), así que va aparte.
  if (pathname === POR_REVISAR) return [{ etiqueta: 'Inicio', href: '/panel' }, { etiqueta: 'Por revisar' }];
  const r = ajusteDe(pathname);
  if (r) {
    const rs = resto(pathname, r.href);
    if (rs.length === 0) return [AJUSTES, { etiqueta: r.etiqueta }];
    // La página de un puesto (plan de Ajustes, B3): «Permisos» lleva a «Puestos», de donde se llegó (decisión 27);
    // «Puesto nuevo» o el nombre del puesto (CrumbName).
    if (esPaginaDePuesto(pathname)) {
      return [AJUSTES, { etiqueta: r.etiqueta, href: permisosHref({ lado: 'puestos' }) }, hija(PUESTOS_HREF, resto(pathname, PUESTOS_HREF), nombre, 'Puesto')];
    }
    return [AJUSTES, { etiqueta: r.etiqueta, href: r.href }, hija(r.href, rs, nombre, r.etiqueta)];
  }
  const p = PARTES.find((x) => x.href !== '/panel' && bajoRuta(pathname, x.href));
  if (p) return [{ etiqueta: p.etiqueta, href: p.href }, hija(p.href, resto(pathname, p.href), nombre, p.etiqueta)];
  return [];
}

/**
 * ¿La parte de esta ruta está en su cuenta? Si no, la pantalla es «sin acceso» y va sin «dónde estás» ni ✕
 * (`b1no`, p5-linea.js:64): no regresa a una parte que no tiene. Un renglón de Ajustes, por sus permisos;
 * una parte del menú, si le sale en él, y una de Reportes, además con el permiso de su dato; lo que no es de ninguna (Avisos, «Por revisar») da `true`.
 */
export function estaEnSuCuenta(pathname: string, perms: ReadonlySet<PermissionKey>): boolean {
  const r = ajusteDe(pathname);
  if (r) return r.anyOf.some((k) => perms.has(k));
  const p = PARTES.find((x) => x.href !== '/panel' && bajoRuta(pathname, x.href));
  if (!p) return true;
  const reporte = p.parte === 'reportes' ? resto(pathname, p.href)[0] : undefined;
  if (reporte && Object.hasOwn(DATO_DE, reporte)) return veReporte(reporte as ParteDeReportes, perms);
  return partesDe(perms).some((x) => x.parte === p.parte);
}

/** La madre (D-56): a dónde va la ✕ si no hay pantalla anterior. La miga anterior o, si no hay, Inicio. */
export function madreDe(pathname: string): string {
  return migasDe(pathname).at(-2)?.href ?? '/panel';
}
