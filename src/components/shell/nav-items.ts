import type { PermissionKey } from '@/lib/permissions/catalog';
import { bajoRuta } from '@/lib/rutas';
import type { SearchItem } from '@/lib/search';

export type NavIcon = 'home' | 'users' | 'store' | 'team' | 'gallery' | 'profile' | 'publish' | 'bell' | 'account';

export type NavGroupKey = 'inicio' | 'pagina' | 'accesos' | 'para-ti';

export type NavItem = {
  href: string;
  label: string;
  /** Frase corta para la tarjeta de Inicio. */
  description: string;
  icon: NavIcon;
  /** Grupo del menú lateral de computadora. */
  group: NavGroupKey;
  /** null = lo ve todo el equipo; si no, basta con tener uno de estos permisos. Sin permiso, no se muestra. */
  anyOf: PermissionKey[] | null;
  /** false = no va en el menú lateral ni en la barra del celular (Publicar vive arriba, en la cabecera). */
  sidebar?: boolean;
  /** Lo que lee el lector de pantalla después del número; por defecto "por revisar". */
  badgeLabel?: string;
};

/** Cada módulo nuevo agrega aquí su destino, su grupo y su permiso. En el celular, los que no caben van a "Más". */
export const NAV_ITEMS: NavItem[] = [
  { href: '/panel', label: 'Inicio', description: '', icon: 'home', group: 'inicio', anyOf: null },
  { href: '/panel/estudio', label: 'Estudio', description: 'Teléfono, dirección, horario y redes', icon: 'store', group: 'pagina', anyOf: ['estudio.ver'] },
  { href: '/panel/equipo', label: 'Equipo', description: 'Coaches y fundadoras que salen en tu página', icon: 'team', group: 'pagina', anyOf: ['equipo.editar', 'perfil.aprobar'] },
  { href: '/panel/galeria', label: 'Galería', description: 'Las fotos de tu página', icon: 'gallery', group: 'pagina', anyOf: ['galeria.editar'] },
  { href: '/panel/mi-perfil', label: 'Mi perfil', description: 'Tu bio, tu certificación y tu foto', icon: 'profile', group: 'pagina', anyOf: ['perfil.proponer'] },
  { href: '/panel/publicar', label: 'Publicar', description: 'Revisa tus cambios y publícalos en tu página', icon: 'publish', group: 'pagina', anyOf: ['web.publicar'], sidebar: false, badgeLabel: 'sin publicar' },
  { href: '/panel/usuarios', label: 'Usuarios', description: 'Quién entra al panel y qué puede hacer', icon: 'users', group: 'accesos', anyOf: ['cuentas.gestionar'] },
  { href: '/panel/avisos', label: 'Avisos', description: 'Lo que pasó y te toca saber', icon: 'bell', group: 'para-ti', anyOf: null },
  { href: '/panel/cuenta', label: 'Mi cuenta', description: 'Tu contraseña, el tamaño de la letra y cerrar sesión', icon: 'account', group: 'para-ti', anyOf: null },
];

export const AVISOS_HREF = '/panel/avisos';

/** La sección está abierta: la misma ruta o una página hija (Inicio solo en su ruta exacta). */
export function isActive(pathname: string, href: string) {
  return bajoRuta(pathname, href, { raiz: href === '/panel' });
}

/** Lo que lee el lector de pantalla después del nombre. No repite el de la campanita ("Avisos, 2 sin leer"). */
export function badgeText(item: NavItem, n: number) {
  if (item.href === AVISOS_HREF) return n === 1 ? '1 aviso sin leer' : `${n} avisos sin leer`;
  return `${n} ${item.badgeLabel ?? 'por revisar'}`;
}

export function isAllowed(item: NavItem, perms: ReadonlySet<PermissionKey>) {
  return item.anyOf === null || item.anyOf.some((k) => perms.has(k));
}

const GROUPS: { key: NavGroupKey; label: string | null }[] = [
  { key: 'inicio', label: null },
  { key: 'pagina', label: 'Tu página' },
  { key: 'accesos', label: 'Accesos' },
  { key: 'para-ti', label: 'Para ti' },
];

export type NavGroup = { key: NavGroupKey; label: string | null; items: NavItem[] };

/** Lo que va en el menú lateral y en la barra del celular: lo que se puede abrir, sin Publicar (vive arriba). */
export function visibleNavItems(perms: ReadonlySet<PermissionKey>): NavItem[] {
  return NAV_ITEMS.filter((i) => i.sidebar !== false && isAllowed(i, perms));
}

/** Menú lateral (computadora): solo lo que se puede abrir, en grupos y sin grupos vacíos. */
export function navGroups(perms: ReadonlySet<PermissionKey>): NavGroup[] {
  const items = visibleNavItems(perms);
  return GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.key) })).filter((g) => g.items.length > 0);
}

/** Secciones en la barra del celular; el quinto lugar siempre es "Más". */
const DOCK_SLOTS = 4;
const ACCOUNT_HREF = '/panel/cuenta';

export type DockItems = { main: NavItem[]; more: NavItem[] };

/**
 * Barra flotante del celular (P3 `.dock`): hasta 4 secciones, en el orden del menú, y "Más".
 * Mi cuenta va siempre en "Más" (el renglón con la foto de la persona), junto con lo que no cupo
 * y "Ver mi página". Por eso "Más" está siempre.
 */
export function dockItems(perms: ReadonlySet<PermissionKey>): DockItems {
  const items = visibleNavItems(perms);
  const others = items.filter((i) => i.href !== ACCOUNT_HREF);
  const account = items.filter((i) => i.href === ACCOUNT_HREF);
  return { main: others.slice(0, DOCK_SLOTS), more: [...others.slice(DOCK_SLOTS), ...account] };
}

/** Las secciones que el buscador ofrece, sin preguntarle nada al servidor. */
export function searchSections(perms: ReadonlySet<PermissionKey>): SearchItem[] {
  return NAV_ITEMS.filter((i) => isAllowed(i, perms)).map((i) => ({ kind: 'seccion', label: i.label, href: i.href, ...(i.description ? { hint: i.description } : {}) }));
}

/** Además de secciones, encuentra personas: solo entonces hace falta pedir la lista. */
export function searchesPeople(perms: ReadonlySet<PermissionKey>) {
  return perms.has('equipo.editar') || perms.has('cuentas.gestionar');
}
