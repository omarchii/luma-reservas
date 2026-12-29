import type { PermissionKey } from '@/lib/permissions/catalog';
import { RENGLONES_AJUSTES, ajusteDe, veAjustes } from '@/lib/panel/ajustes-registro';
import { DATO_DE } from '@/lib/panel/reportes/acceso';
import { bajoRuta } from '@/lib/rutas';

/** Un ícono por destino: partes, renglones de Ajustes y Avisos (los dibuja nav-icons.ts). */
export type NavIcon = 'inicio' | 'clases' | 'alumnas' | 'reportes' | 'mi-perfil' | 'ajustes' | 'cuenta' | 'estudio' | 'equipo' | 'galeria' | 'publicar' | 'permisos' | 'avisos'
  | 'horario' | 'reformers' | 'paquetes' | 'politicas' | 'textos' | 'icono';

export type Parte = 'inicio' | 'clases' | 'alumnas' | 'reportes' | 'mi-perfil' | 'ajustes' | 'cuenta';

export type ParteDef = {
  parte: Parte;
  href: string;
  etiqueta: string;
  icono: NavIcon;
  /** null = todo el equipo; si no, basta con uno. Ajustes no lo usa: sale si la persona tiene algún renglón (`veAjustes`). */
  anyOf: readonly PermissionKey[] | null;
  /** Este, además de uno de `anyOf`. */
  ademas?: PermissionKey;
  /** false mientras la parte no tiene pantalla: no sale en el menú ni en la barra. */
  existe: boolean;
};

/**
 * Las partes del panel, en el orden de `partesDe` del dibujo (p5-cuentas.js:19-26). El menú y la barra se arman por permisos,
 * no por puesto (spec §4). Caja entra aquí cuando exista, después de Alumnas. Reportes pide «Ver los reportes» y uno de los
 * permisos de sus números (spec 4b §8).
 */
export const PARTES: readonly ParteDef[] = [
  { parte: 'inicio', href: '/panel', etiqueta: 'Inicio', icono: 'inicio', anyOf: null, existe: true },
  { parte: 'clases', href: '/panel/clases', etiqueta: 'Clases', icono: 'clases', anyOf: ['clases.ver_todas', 'clases.ver_propias'], existe: true },
  { parte: 'alumnas', href: '/panel/alumnas', etiqueta: 'Alumnas', icono: 'alumnas', anyOf: ['alumnas.ver'], existe: true },
  { parte: 'reportes', href: '/panel/reportes', etiqueta: 'Reportes', icono: 'reportes', anyOf: Object.values(DATO_DE), ademas: 'reportes.ver', existe: true },
  { parte: 'mi-perfil', href: '/panel/mi-perfil', etiqueta: 'Mi perfil', icono: 'mi-perfil', anyOf: ['perfil.proponer'], existe: true },
  { parte: 'ajustes', href: '/panel/ajustes', etiqueta: 'Ajustes', icono: 'ajustes', anyOf: null, existe: true },
  { parte: 'cuenta', href: '/panel/cuenta', etiqueta: 'Cuenta', icono: 'cuenta', anyOf: null, existe: true },
];

export const AVISOS_HREF = '/panel/avisos';

/** La sección está abierta: la misma ruta o una página hija (Inicio solo en su ruta exacta). */
export function isActive(pathname: string, href: string) {
  return bajoRuta(pathname, href, { raiz: href === '/panel' });
}

function permite(p: ParteDef, perms: ReadonlySet<PermissionKey>) {
  if (p.parte === 'ajustes') return veAjustes(perms);
  if (p.ademas && !perms.has(p.ademas)) return false;
  return p.anyOf === null || p.anyOf.some((k) => perms.has(k));
}

/**
 * Las partes que le tocan a esta persona. Clases dice «Mis clases» a quien no ve todas.
 * `conPendientes` incluye las que todavía no tienen pantalla: solo para probar la regla completa.
 */
export function partesDe(perms: ReadonlySet<PermissionKey>, { conPendientes = false }: { conPendientes?: boolean } = {}): ParteDef[] {
  return PARTES.filter((p) => (p.existe || conPendientes) && permite(p, perms)).map((p) =>
    p.parte === 'clases' && !perms.has('clases.ver_todas') ? { ...p, etiqueta: 'Mis clases' } : p,
  );
}

const LUGARES = 4;

/** La barra del celular: cuatro o menos, todas; si son más, las tres primeras y «Más» con el resto (spec §4). */
export function barraDe(partes: readonly ParteDef[]): { barra: ParteDef[]; mas: ParteDef[] } {
  if (partes.length <= LUGARES) return { barra: [...partes], mas: [] };
  return { barra: partes.slice(0, LUGARES - 1), mas: partes.slice(LUGARES - 1) };
}

const ABAJO: readonly Parte[] = ['reportes', 'ajustes'];

/**
 * El menú de computadora: arriba lo del trabajo; abajo, tras la línea, Reportes y Ajustes (p5-linea.js:36-42). Sin «Cuenta»: a Mi cuenta
 * se llega con la foto de quien tiene la sesión, al fondo del menú (crítica 1, 2026-12-15). Solo computadora: la barra y «Más»
 * del celular la siguen trayendo (`barraDe`).
 */
export function menuDe(partes: readonly ParteDef[]): { arriba: ParteDef[]; abajo: ParteDef[] } {
  const suyas = partes.filter((p) => p.parte !== 'cuenta');
  return { arriba: suyas.filter((p) => !ABAJO.includes(p.parte)), abajo: suyas.filter((p) => ABAJO.includes(p.parte)) };
}

/** ¿Se abre desde el menú? Esas son las madres: no llevan «dónde estás» ni ✕. */
export function esDelMenu(pathname: string): boolean {
  return PARTES.some((p) => p.href === pathname);
}

/** «Por revisar» se abre desde el aviso de «Te esperan»: es hija del Inicio (DIBUJO-q §4.11). */
const HIJAS_DEL_INICIO = ['/panel/por-revisar'];

/**
 * La parte encendida en el menú y en la barra: la de la ruta o, en un renglón de Ajustes y sus hijas, Ajustes; en una hija
 * del Inicio («Por revisar», `p16`: el dibujo marca «Inicio»), Inicio. Avisos, ninguna.
 */
export function parteDe(pathname: string): Parte | null {
  if (HIJAS_DEL_INICIO.some((h) => bajoRuta(pathname, h))) return 'inicio';
  const p = PARTES.find((x) => isActive(pathname, x.href));
  if (p) return p.parte;
  return ajusteDe(pathname) ? 'ajustes' : null;
}

/** El ícono de un destino (para el buscador). */
export function iconoDeRuta(href: string): NavIcon | null {
  return PARTES.find((p) => p.href === href)?.icono ?? RENGLONES_AJUSTES.find((r) => r.href === href)?.icono ?? (href === AVISOS_HREF ? 'avisos' : null);
}
