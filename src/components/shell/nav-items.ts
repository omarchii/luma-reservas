import type { PermissionKey } from '@/lib/permissions/catalog';
import { RENGLONES_AJUSTES, ajusteDe, renglonesPara, veAjustes } from '@/lib/panel/ajustes-registro';
import { bajoRuta } from '@/lib/rutas';
import type { SearchItem } from '@/lib/search';

/** Un ícono por destino: partes, renglones de Ajustes y Avisos (los dibuja nav-icons.ts). */
export type NavIcon = 'inicio' | 'clases' | 'alumnas' | 'mi-perfil' | 'ajustes' | 'cuenta' | 'estudio' | 'equipo' | 'galeria' | 'publicar' | 'permisos' | 'avisos';

export type Parte = 'inicio' | 'clases' | 'alumnas' | 'mi-perfil' | 'ajustes' | 'cuenta';

export type ParteDef = {
  parte: Parte;
  href: string;
  etiqueta: string;
  icono: NavIcon;
  /** null = todo el equipo; si no, basta con uno. Ajustes no lo usa: sale si la persona tiene algún renglón (`veAjustes`). */
  anyOf: readonly PermissionKey[] | null;
  /** false mientras la parte no tiene pantalla: no sale en el menú ni en la barra. */
  existe: boolean;
};

/**
 * Las partes del panel, en el orden de `partesDe` del dibujo (p5-cuentas.js:19-26). El menú y la barra se arman por permisos,
 * no por puesto (spec §4). Caja y Reportes entran aquí cuando existan: Caja entre Alumnas y Ajustes.
 */
export const PARTES: readonly ParteDef[] = [
  { parte: 'inicio', href: '/panel', etiqueta: 'Inicio', icono: 'inicio', anyOf: null, existe: true },
  { parte: 'clases', href: '/panel/clases', etiqueta: 'Clases', icono: 'clases', anyOf: ['clases.ver_todas', 'clases.ver_propias'], existe: false },
  { parte: 'alumnas', href: '/panel/alumnas', etiqueta: 'Alumnas', icono: 'alumnas', anyOf: ['alumnas.ver'], existe: false },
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

const ABAJO: readonly Parte[] = ['ajustes', 'cuenta'];

/** El menú de computadora: arriba lo del trabajo; abajo, tras la línea, Ajustes y Cuenta (p5-linea.js:36-42). */
export function menuDe(partes: readonly ParteDef[]): { arriba: ParteDef[]; abajo: ParteDef[] } {
  return { arriba: partes.filter((p) => !ABAJO.includes(p.parte)), abajo: partes.filter((p) => ABAJO.includes(p.parte)) };
}

/** ¿Se abre desde el menú? Esas son las madres: no llevan «dónde estás» ni ✕. */
export function esDelMenu(pathname: string): boolean {
  return PARTES.some((p) => p.href === pathname);
}

/** La parte encendida en el menú y en la barra: la de la ruta o, en un renglón de Ajustes y sus hijas, Ajustes. Avisos, ninguna. */
export function parteDe(pathname: string): Parte | null {
  const p = PARTES.find((x) => isActive(pathname, x.href));
  if (p) return p.parte;
  return ajusteDe(pathname) ? 'ajustes' : null;
}

/** El ícono de un destino (para el buscador). */
export function iconoDeRuta(href: string): NavIcon | null {
  return PARTES.find((p) => p.href === href)?.icono ?? RENGLONES_AJUSTES.find((r) => r.href === href)?.icono ?? (href === AVISOS_HREF ? 'avisos' : null);
}

/** Lo que el buscador lee a la derecha y en lo que también busca (las frases de antes, para que se encuentre igual). */
const PISTAS: Partial<Record<string, string>> = {
  '/panel/mi-perfil': 'Tu bio, tu certificación y tu foto',
  '/panel/ajustes': 'Tu página, las clases y los permisos',
  '/panel/cuenta': 'Tu contraseña, el tamaño de la letra y cerrar sesión',
  '/panel/estudio': 'Teléfono, dirección, horario y redes',
  '/panel/equipo': 'Coaches y fundadoras que salen en tu página',
  '/panel/galeria': 'Las fotos de tu página',
  '/panel/publicar': 'Revisa tus cambios y publícalos en tu página',
  '/panel/usuarios': 'Quién entra al panel y qué puede hacer',
  '/panel/avisos': 'Lo que pasó y te toca saber',
};

/** Las secciones que el buscador ofrece, sin preguntarle nada al servidor: las partes, los renglones de Ajustes y Avisos. */
export function searchSections(perms: ReadonlySet<PermissionKey>): SearchItem[] {
  const destinos = [
    ...partesDe(perms).map((p) => ({ label: p.etiqueta, href: p.href })),
    ...renglonesPara(perms).map((r) => ({ label: r.etiqueta, href: r.href })),
    { label: 'Avisos', href: AVISOS_HREF },
  ];
  return destinos.map((d) => ({ kind: 'seccion', label: d.label, href: d.href, ...(PISTAS[d.href] ? { hint: PISTAS[d.href] } : {}) }));
}

/** Además de secciones, encuentra personas: solo entonces hace falta pedir la lista. */
export function searchesPeople(perms: ReadonlySet<PermissionKey>) {
  return perms.has('equipo.editar') || perms.has('cuentas.gestionar');
}
