import type { NavIcon } from '@/components/shell/nav-items';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { bajoRuta } from '@/lib/rutas';

/**
 * Los renglones de la página de Ajustes (spec del panel §4 «Registros» y §9 «La lista de Ajustes»; dibujo: bloque 5, `ajustes`).
 * Cada plan suma aquí los suyos; un renglón cuya pantalla todavía no existe va con `existe: false` y no aparece.
 * Las direcciones no cambian (decisión 2 del esqueleto): «dónde estás» dice «Ajustes › Estudio».
 */
export const GRUPOS_AJUSTES = ['Tu página', 'Las clases', 'Lo que vendes', 'Las reglas', 'La app y el equipo'] as const;
export type GrupoAjustes = (typeof GRUPOS_AJUSTES)[number];

export type RenglonAjustes = {
  clave: string;
  grupo: GrupoAjustes;
  etiqueta: string;
  href: string;
  /** Basta con uno de estos permisos. */
  anyOf: readonly PermissionKey[];
  icono: NavIcon;
  existe: boolean;
};

export const RENGLONES_AJUSTES: readonly RenglonAjustes[] = [
  { clave: 'estudio', grupo: 'Tu página', etiqueta: 'Estudio', href: '/panel/estudio', anyOf: ['estudio.ver'], icono: 'estudio', existe: true },
  { clave: 'equipo', grupo: 'Tu página', etiqueta: 'Equipo', href: '/panel/equipo', anyOf: ['equipo.editar', 'perfil.aprobar'], icono: 'equipo', existe: true },
  { clave: 'galeria', grupo: 'Tu página', etiqueta: 'Galería', href: '/panel/galeria', anyOf: ['galeria.editar'], icono: 'galeria', existe: true },
  { clave: 'publicar', grupo: 'Tu página', etiqueta: 'Publicar', href: '/panel/publicar', anyOf: ['web.publicar'], icono: 'publicar', existe: true },
  // Plan de Ajustes (C1). Apagados hasta que su pantalla esté unida: la sesión pasa cada uno a `existe: true` al cerrar
  // su tanda (paso de la sesión, después de C3 en este plan). Recepción ve Paquetes y Políticas con `ajustes.ver`.
  { clave: 'horario', grupo: 'Las clases', etiqueta: 'El horario de siempre', href: '/panel/ajustes/horario', anyOf: ['horario.editar'], icono: 'horario', existe: false },
  { clave: 'reformers', grupo: 'Las clases', etiqueta: 'Los reformers', href: '/panel/ajustes/reformers', anyOf: ['horario.editar'], icono: 'reformers', existe: false },
  { clave: 'paquetes', grupo: 'Lo que vendes', etiqueta: 'Paquetes', href: '/panel/ajustes/paquetes', anyOf: ['ajustes.ver', 'paquetes.editar'], icono: 'paquetes', existe: false },
  { clave: 'politicas', grupo: 'Las reglas', etiqueta: 'Políticas', href: '/panel/ajustes/politicas', anyOf: ['ajustes.ver', 'politicas.editar'], icono: 'politicas', existe: false },
  { clave: 'textos', grupo: 'Las reglas', etiqueta: 'Textos legales', href: '/panel/ajustes/textos', anyOf: ['textos.editar'], icono: 'textos', existe: false },
  { clave: 'icono', grupo: 'La app y el equipo', etiqueta: 'Ícono de la app', href: '/panel/ajustes/icono', anyOf: ['textos.editar'], icono: 'icono', existe: false },
  { clave: 'permisos', grupo: 'La app y el equipo', etiqueta: 'Permisos', href: '/panel/usuarios', anyOf: ['cuentas.gestionar'], icono: 'permisos', existe: true },
];

/** Los renglones que esta persona puede abrir, en el orden del registro. `lista` solo cambia en las pruebas. */
export function renglonesPara(perms: ReadonlySet<PermissionKey>, lista: readonly RenglonAjustes[] = RENGLONES_AJUSTES): RenglonAjustes[] {
  return lista.filter((r) => r.existe && r.anyOf.some((k) => perms.has(k)));
}

export type GrupoVisible = { grupo: GrupoAjustes; renglones: RenglonAjustes[] };

/** Los grupos de la página, sin grupos vacíos. */
export function gruposPara(perms: ReadonlySet<PermissionKey>): GrupoVisible[] {
  const rs = renglonesPara(perms);
  return GRUPOS_AJUSTES.map((grupo) => ({ grupo, renglones: rs.filter((r) => r.grupo === grupo) })).filter((g) => g.renglones.length > 0);
}

/** Sin ningún renglón no hay Ajustes: ni en el menú ni por la dirección. */
export function veAjustes(perms: ReadonlySet<PermissionKey>): boolean {
  return renglonesPara(perms).length > 0;
}

/** El renglón al que pertenece una ruta (la suya o una hija), para «dónde estás» y para encender Ajustes en el menú. */
export function ajusteDe(pathname: string): RenglonAjustes | null {
  return RENGLONES_AJUSTES.find((r) => bajoRuta(pathname, r.href)) ?? null;
}

export type AvisoDeRenglon = { texto: string } | { numero: number; etiqueta: string };

/**
 * Lo único que dice un renglón además de su nombre: algo pendiente (D-54).
 * Equipo: los cambios que mandaron las coaches. Publicar: los cambios que esperan salir, como número (p5-v2.js:69,71).
 */
export function avisoDeRenglon(clave: string, { porRevisar, porPublicar }: { porRevisar: number; porPublicar: number }): AvisoDeRenglon | null {
  if (clave === 'equipo' && porRevisar > 0) return { texto: `${porRevisar} ${porRevisar === 1 ? 'cambio' : 'cambios'} por revisar` };
  if (clave === 'publicar' && porPublicar > 0) return { numero: porPublicar, etiqueta: `${porPublicar} por publicar` };
  return null;
}
