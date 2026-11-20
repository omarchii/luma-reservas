import type { PermissionKey } from '@/lib/permissions/catalog';

export type NavIcon = 'home' | 'users' | 'store' | 'team' | 'gallery' | 'profile' | 'publish' | 'bell' | 'account';

export type NavGroupKey = 'pagina' | 'accesos' | 'para-ti';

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
  /** En el teléfono, Usuarios, Avisos y Mi cuenta no van en la barra inferior. */
  mobileBar: boolean;
  /** false = no va en el menú lateral de computadora (Publicar vive arriba, en la cabecera). */
  sidebar?: boolean;
  /** Lo que lee el lector de pantalla después del número; por defecto "por revisar". */
  badgeLabel?: string;
};

/** Cada módulo nuevo agrega aquí su destino, su grupo y su permiso. La barra del teléfono admite 5. */
export const NAV_ITEMS: NavItem[] = [
  { href: '/panel', label: 'Inicio', description: '', icon: 'home', group: 'pagina', anyOf: null, mobileBar: true },
  { href: '/panel/estudio', label: 'Estudio', description: 'Teléfono, dirección, horario y redes', icon: 'store', group: 'pagina', anyOf: ['estudio.ver'], mobileBar: true },
  { href: '/panel/equipo', label: 'Equipo', description: 'Coaches y fundadoras que salen en tu página', icon: 'team', group: 'pagina', anyOf: ['equipo.editar', 'perfil.aprobar'], mobileBar: true },
  { href: '/panel/galeria', label: 'Galería', description: 'Las 3 fotos del estudio en tu página', icon: 'gallery', group: 'pagina', anyOf: ['galeria.editar'], mobileBar: true },
  { href: '/panel/mi-perfil', label: 'Mi perfil', description: 'Tu bio, tu certificación y tu foto', icon: 'profile', group: 'pagina', anyOf: ['perfil.proponer'], mobileBar: true },
  { href: '/panel/publicar', label: 'Publicar', description: 'Revisa tus cambios y publícalos en tu página', icon: 'publish', group: 'pagina', anyOf: ['web.publicar'], mobileBar: true, sidebar: false, badgeLabel: 'sin publicar' },
  { href: '/panel/usuarios', label: 'Usuarios', description: 'Quién entra al panel y qué puede hacer', icon: 'users', group: 'accesos', anyOf: ['cuentas.gestionar'], mobileBar: false },
  { href: '/panel/avisos', label: 'Avisos', description: 'Lo que pasó y te toca saber', icon: 'bell', group: 'para-ti', anyOf: null, mobileBar: false },
  { href: '/panel/cuenta', label: 'Mi cuenta', description: 'Tu contraseña, el tamaño de la letra y cerrar sesión', icon: 'account', group: 'para-ti', anyOf: null, mobileBar: false },
];

export const AVISOS_HREF = '/panel/avisos';

/** La sección está abierta: la misma ruta o una página hija (Inicio solo en su ruta exacta). */
export function isActive(pathname: string, href: string) {
  return pathname === href || (href !== '/panel' && pathname.startsWith(href + '/'));
}

export function isAllowed(item: NavItem, perms: ReadonlySet<PermissionKey>) {
  return item.anyOf === null || item.anyOf.some((k) => perms.has(k));
}

const GROUPS: { key: NavGroupKey; label: string }[] = [
  { key: 'pagina', label: 'Tu página' },
  { key: 'accesos', label: 'Accesos' },
  { key: 'para-ti', label: 'Para ti' },
];

export type NavGroup = { key: NavGroupKey; label: string; items: NavItem[] };

/** Menú lateral (computadora): solo lo que se puede abrir, en grupos y sin grupos vacíos. */
export function navGroups(perms: ReadonlySet<PermissionKey>): NavGroup[] {
  const items = NAV_ITEMS.filter((i) => i.sidebar !== false && isAllowed(i, perms));
  return GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.key) })).filter((g) => g.items.length > 0);
}

const MOBILE_SLOTS = 5;
const PUBLISH_HREF = '/panel/publicar';

/** Barra del teléfono: solo lo que se puede abrir. Si no cabe todo, Publicar se queda. */
export function mobileBarItems(perms: ReadonlySet<PermissionKey>) {
  const items = NAV_ITEMS.filter((i) => i.mobileBar && isAllowed(i, perms));
  if (items.length <= MOBILE_SLOTS) return items;
  const publish = items.filter((i) => i.href === PUBLISH_HREF);
  return [...items.filter((i) => i.href !== PUBLISH_HREF).slice(0, MOBILE_SLOTS - publish.length), ...publish];
}
