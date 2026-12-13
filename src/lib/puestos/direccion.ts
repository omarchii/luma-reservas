// Sin base: dónde vive Permisos y cómo se escriben en la dirección su lado y su filtro. Así el regreso desde la cuenta
// de una persona, desde Agregar persona o desde la página de un puesto vuelve como estaba (decisión 21), y el «Listo» al
// crear un puesto, «Ver a Sofi» y la pantalla madre de un puesto abren donde dice la spec (lectura 10, renglón 1002).

/** Permisos no cambia de dirección al vivir en Ajustes (3d, 5.2). */
export const PERMISOS_HREF = '/panel/usuarios';

export type LadoPermisos = 'personas' | 'puestos';

/**
 * El valor del filtro que no es la clave de un puesto (una clave es `duena`, `recepcion`, `coach` o `p_…`). «Sin puesto»
 * ya no existe (2026-12-13, decisión del usuario: toda cuenta lleva puesto salvo Soporte): un `?puesto=sin-puesto` viejo
 * no encuentra opción y cae en «Todas» (`filtroElegido`).
 */
export const FILTRO_SOPORTE = 'soporte';

/** `?lado=puestos` y `?puesto=<clave | soporte>`; «Personas» y «Todas» no se escriben. */
export function permisosHref({ lado = 'personas', puesto = null }: { lado?: LadoPermisos; puesto?: string | null } = {}): string {
  const q = new URLSearchParams();
  if (lado === 'puestos') q.set('lado', 'puestos');
  if (puesto) q.set('puesto', puesto);
  const s = q.toString();
  return s ? `${PERMISOS_HREF}?${s}` : PERMISOS_HREF;
}

/** Lo que dice la dirección (`useSearchParams()` o un `URLSearchParams`). Lo que no entiende es «Personas», sin filtro. */
export function leerPermisos(q: { get(nombre: string): string | null }): { lado: LadoPermisos; puesto: string | null } {
  const puesto = q.get('puesto');
  return { lado: q.get('lado') === 'puestos' ? 'puestos' : 'personas', puesto: puesto ? puesto : null };
}

/** Donde viven las páginas de los puestos (B3). `/panel/usuarios/puestos` sola no es pantalla: lleva a «Puestos». */
export const PUESTOS_HREF = `${PERMISOS_HREF}/puestos`;

/** La página de un puesto, nuevo o uno que existe: «dónde estás» le pone sus migas y su madre (B3). */
export function esPaginaDePuesto(pathname: string): boolean {
  return pathname.startsWith(`${PUESTOS_HREF}/`) && pathname.length > PUESTOS_HREF.length + 1;
}

/** «Agregar un puesto» (B2 y B3). */
export const PUESTO_NUEVO_HREF = `${PUESTOS_HREF}/nuevo`;

/** «Con qué empieza» un puesto: tocar su tarjeta (B2), su página (B3). */
export function puestoHref(clave: string): string {
  return `${PUESTOS_HREF}/${encodeURIComponent(clave)}`;
}

/** Agregar persona (B6); con `puesto`, ya elegido («Invitar a alguien» de un puesto sin nadie). */
export function agregarPersonaHref(puesto?: string | null): string {
  return puesto ? `${PERMISOS_HREF}/nueva?puesto=${encodeURIComponent(puesto)}` : `${PERMISOS_HREF}/nueva`;
}

/** La cuenta de una persona (B4). */
export function personaHref(id: string): string {
  return `${PERMISOS_HREF}/${encodeURIComponent(id)}`;
}
