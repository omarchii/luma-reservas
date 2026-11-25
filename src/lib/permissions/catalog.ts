export const PERMISSION_CATALOG = [
  { key: 'estudio.ver', label: 'Ver los datos del estudio', description: 'Puede ver teléfono, dirección y horarios, sin cambiarlos.' },
  { key: 'estudio.editar', label: 'Cambiar los datos del estudio', description: 'Teléfono, dirección, horario de atención y redes.' },
  { key: 'equipo.editar', label: 'Cambiar el equipo', description: 'Agregar, editar, ordenar u ocultar a coaches y fundadoras.' },
  { key: 'perfil.proponer', label: 'Proponer cambios a su propio perfil', description: 'Sus cambios llegan a revisión antes de salir en la página.' },
  { key: 'perfil.aprobar', label: 'Aprobar cambios de perfil de las coaches', description: 'Revisa lo que proponen las coaches y lo acepta o lo rechaza.' },
  { key: 'galeria.editar', label: 'Cambiar las fotos de la galería', description: 'Las fotos de tu página, menos las del equipo.' },
  { key: 'cuentas.gestionar', label: 'Manejar las cuentas del equipo', description: 'Agregar personas, darles o quitarles permisos y desactivarlas.' },
  { key: 'web.publicar', label: 'Publicar en la página', description: 'Hace que los cambios hechos en el panel se vean en lumapilates.mx.' },
] as const;

export type PermissionKey = (typeof PERMISSION_CATALOG)[number]['key'];

const KEYS = new Set<string>(PERMISSION_CATALOG.map((p) => p.key));
export function isPermissionKey(value: string): value is PermissionKey {
  return KEYS.has(value);
}

export const ROLE_KEYS = ['duena', 'recepcion', 'coach'] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

/** Orden para mostrar los roles en pantalla: de lo más común a lo que da más acceso. */
export const ROLE_ORDER: readonly RoleKey[] = ['coach', 'recepcion', 'duena'];
/** A quién se le ofrece ligar su cuenta con su ficha en Equipo. Recepción no tiene ficha en la página. No da permisos. */
export const ROLES_WITH_CARD: readonly RoleKey[] = ['coach', 'duena'];
/** Para qué sirve ligarla: la foto, siempre; proponer cambios, solo las coaches. */
export const cardHint = (role: RoleKey) => (role === 'coach' ? 'Así su foto sale sola en el panel y podrá proponer cambios a su bio y su foto.' : 'Así su foto sale sola en el panel.');

export function toRoleKey(value: string | null | undefined): RoleKey | null {
  return ROLE_KEYS.find((k) => k === value) ?? null;
}

/** Lo que las pantallas necesitan del catálogo (sin las partes internas). */
export const PERMISSION_OPTIONS = PERMISSION_CATALOG.map(({ key, label, description }) => ({ key, label, description }));

export const ROLE_LABELS: Record<RoleKey, string> = {
  duena: 'Gerencia',
  recepcion: 'Recepción',
  coach: 'Coach',
};

/** Solo se usan la primera vez que aparece un rol o un permiso; después manda lo guardado en la base. */
export const DEFAULT_ROLE_TEMPLATES: Record<RoleKey, readonly PermissionKey[]> = {
  duena: ['estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar'],
  recepcion: [],
  coach: ['perfil.proponer'],
};

export function permissionLabel(key: PermissionKey) {
  return PERMISSION_CATALOG.find((p) => p.key === key)!.label;
}

/** Ordena según el catálogo, para mostrar siempre las casillas en el mismo orden. */
export function sortByCatalog(keys: Iterable<PermissionKey>): PermissionKey[] {
  const set = new Set(keys);
  return PERMISSION_CATALOG.map((p) => p.key).filter((k) => set.has(k));
}
