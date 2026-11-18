import type { PermissionKey } from '@/lib/permissions/catalog';

export type NavIcon = 'home' | 'users' | 'store' | 'team' | 'gallery' | 'profile' | 'publish';

export type NavItem = {
  href: string;
  label: string;
  /** Frase corta para la tarjeta de Inicio. */
  description: string;
  icon: NavIcon;
  /** null = lo ve todo el equipo; si no, basta con tener uno de estos permisos. */
  anyOf: PermissionKey[] | null;
  /** En el teléfono, Usuarios entra por el avatar, no por la barra inferior. */
  mobileBar: boolean;
  /** Sin permiso, no se muestra (en vez de mostrarse con candado). */
  hideWhenLocked?: boolean;
  /** false = no va en el menú lateral de computadora (allá está la cabecera con Publicar). */
  sidebar?: boolean;
  /** Lo que lee el lector de pantalla después del número; por defecto "por revisar". */
  badgeLabel?: string;
};

/** Cada módulo nuevo agrega aquí su destino y su permiso. La barra del teléfono admite 5. */
export const NAV_ITEMS: NavItem[] = [
  { href: '/panel', label: 'Inicio', description: '', icon: 'home', anyOf: null, mobileBar: true },
  { href: '/panel/estudio', label: 'Estudio', description: 'Teléfono, dirección, horario y redes', icon: 'store', anyOf: ['estudio.ver'], mobileBar: true },
  { href: '/panel/equipo', label: 'Equipo', description: 'Coaches y fundadoras que salen en tu página', icon: 'team', anyOf: ['equipo.editar', 'perfil.aprobar'], mobileBar: true },
  { href: '/panel/galeria', label: 'Galería', description: 'Las 3 fotos del estudio en tu página', icon: 'gallery', anyOf: ['galeria.editar'], mobileBar: true },
  { href: '/panel/mi-perfil', label: 'Mi perfil', description: 'Tu bio, tu certificación y tu foto', icon: 'profile', anyOf: ['perfil.proponer'], mobileBar: true, hideWhenLocked: true },
  { href: '/panel/publicar', label: 'Publicar', description: 'Revisa tus cambios y publícalos en tu página', icon: 'publish', anyOf: ['web.publicar'], mobileBar: true, hideWhenLocked: true, sidebar: false, badgeLabel: 'sin publicar' },
  { href: '/panel/usuarios', label: 'Usuarios', description: 'Quién entra al sistema y qué puede hacer', icon: 'users', anyOf: ['cuentas.gestionar'], mobileBar: false },
];

export function isAllowed(item: NavItem, perms: ReadonlySet<PermissionKey>) {
  return item.anyOf === null || item.anyOf.some((k) => perms.has(k));
}

/** Menú lateral (computadora): con candado o sin él, menos lo que se oculta sin permiso y lo que no va ahí. */
export function visibleItems(perms: ReadonlySet<PermissionKey>) {
  return NAV_ITEMS.filter((i) => i.sidebar !== false && (!i.hideWhenLocked || isAllowed(i, perms)));
}

const MOBILE_SLOTS = 5;
const PUBLISH_HREF = '/panel/publicar';

/** Barra del teléfono: solo lo que se puede abrir (en 5 espacios no caben candados). Si no cabe todo, Publicar se queda. */
export function mobileBarItems(perms: ReadonlySet<PermissionKey>) {
  const items = NAV_ITEMS.filter((i) => i.mobileBar && isAllowed(i, perms));
  if (items.length <= MOBILE_SLOTS) return items;
  const publish = items.filter((i) => i.href === PUBLISH_HREF);
  return [...items.filter((i) => i.href !== PUBLISH_HREF).slice(0, MOBILE_SLOTS - publish.length), ...publish];
}
