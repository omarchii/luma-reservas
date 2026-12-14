/*
 * Los puestos son datos (decisión 12; spec del panel, sección 9, «Los puestos son datos»): su nombre, su orden y su
 * plantilla viven en la tabla `puesto`. Aquí solo lo que no lee la base y usa también el navegador: los tres de siempre
 * por su clave, cómo se compara un nombre, los nombres que no se pueden usar, el orden de tarjetas, hojas y filtro, y las
 * frases dibujadas de los tres. Sin imports: lo importan `catalog.ts` (solo el tipo) y los scripts.
 */

/** Los tres que trae la app, por su clave (no cambia: la de Gerencia sigue siendo `duena`). */
export const PUESTOS_DE_SIEMPRE = ['duena', 'recepcion', 'coach'] as const;
export type PuestoDeSiempre = (typeof PUESTOS_DE_SIEMPRE)[number];

export function esPuestoDeSiempre(clave: string | null | undefined): clave is PuestoDeSiempre {
  return (PUESTOS_DE_SIEMPRE as readonly string[]).includes(clave ?? '');
}

/** Lo más largo del nombre de un puesto, en letras. */
export const NOMBRE_MAX = 24;

/**
 * Como se guarda el nombre: sin lo que no se ve (\p{DI}: ancho cero, marcas de dirección, guion suave, selectores de
 * variante, rellenos del coreano), con los espacios, controles y el braille en blanco (U+2800) juntos en un espacio, y
 * cada letra en uno con su acento (NFC, al final: un invisible en medio no dejaría juntarlos). Así dos nombres que se
 * ven iguales por algo que no se ve no son dos puestos, y el largo cuenta letras.
 */
export function limpiarNombre(nombre: string): string {
  return nombre
    .replace(/\p{DI}/gu, '')
    .replace(/[\s\p{Cc}\u2800]+/gu, ' ')
    .trim()
    .normalize('NFC');
}

/**
 * Para comparar nombres (`puesto.nombre_comparar`, con su índice único): ya limpio (`limpiarNombre`), sin acentos (NFD sin
 * sus marcas) y en minúsculas. Para las letras del español da lo mismo que el buscador de
 * src/lib/equipo/reservas.ts (`planoJs`), que tampoco usa `unaccent`; aquí solo lo escribe el servidor.
 */
export function normalizarNombre(nombre: string): string {
  return limpiarNombre(nombre)
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Ya normalizados: «Soporte», «Todas» y «Coaches» son opciones del filtro; ningún puesto se llama así (duda 1). «Sin puesto»
 * ya no es opción (2026-12-13), pero sigue reservado: un puesto con ese nombre confundiría.
 */
export const NOMBRES_RESERVADOS: readonly string[] = ['soporte', 'sin puesto', 'todas', 'coaches'];

/** La primera letra del nombre, en mayúscula: el círculo de un puesto agregado (decisión 23). */
export function inicialDe(nombre: string): string {
  const primera = [...nombre.trim()][0];
  return primera ? primera.toLocaleUpperCase('es-MX') : '';
}

export const SOPORTE_NOMBRE = 'Soporte';

/** Un puesto para las pantallas. `creadoAt` en ISO. */
export type PuestoVista = { clave: string; nombre: string; deSiempre: boolean; orden: number; creadoAt: string };

function porCreacion(a: Pick<PuestoVista, 'creadoAt' | 'clave'>, b: Pick<PuestoVista, 'creadoAt' | 'clave'>): number {
  if (a.creadoAt !== b.creadoAt) return a.creadoAt < b.creadoAt ? -1 : 1;
  if (a.clave !== b.clave) return a.clave < b.clave ? -1 : 1;
  return 0;
}

/** Tarjetas y hojas (decisiones 24 y 25): por `orden` (Coach 1, Recepción 2, Gerencia 3, agregados 1000), luego `creadoAt` y `clave`. */
export function ordenarPuestos<T extends Pick<PuestoVista, 'orden' | 'creadoAt' | 'clave'>>(ps: readonly T[]): T[] {
  return [...ps].sort((a, b) => a.orden - b.orden || porCreacion(a, b));
}

/** El filtro, como ya estaba dibujado: Gerencia, Recepción y Coaches. */
export const ORDEN_EN_FILTRO: readonly PuestoDeSiempre[] = ['duena', 'recepcion', 'coach'];

/** El filtro: los tres en `ORDEN_EN_FILTRO`, luego los agregados por `creadoAt` (y `clave`). */
export function ordenEnFiltro<T extends Pick<PuestoVista, 'clave' | 'creadoAt'>>(ps: readonly T[]): T[] {
  const lugar = (clave: string) => {
    const i = (ORDEN_EN_FILTRO as readonly string[]).indexOf(clave);
    return i < 0 ? ORDEN_EN_FILTRO.length : i;
  };
  return [...ps].sort((a, b) => lugar(a.clave) - lugar(b.clave) || porCreacion(a, b));
}

/** Lo que dicen los tres en el filtro («Coaches» en plural, como el dibujo). */
export const ETIQUETA_EN_FILTRO: Record<PuestoDeSiempre, string> = { duena: 'Gerencia', recepcion: 'Recepción', coach: 'Coaches' };

/** Las frases dibujadas de los tres; valen mientras su plantilla sea la de fábrica (`esDeFabrica`, frase.ts). */
export const FRASE_DE_FABRICA: Record<'puesto' | 'filtro', Record<PuestoDeSiempre, string>> = {
  puesto: {
    coach: 'Su perfil, sus clases, pasar lista y la nota de la clase.',
    recepcion: 'Todas las clases, reservar por una alumna y contestar pausas.',
    duena: 'Todo en el panel.',
  },
  filtro: { duena: 'Hace todo en el panel', recepcion: 'Clases, alumnas y reservas', coach: 'Sus clases y su perfil' },
};

/**
 * «¿Cuál es su ficha en el equipo?» (spec del panel, sección 9, «La ficha del equipo»; decisión 12): se ofrece a
 * cualquiera; «…y podrá proponer cambios a su presentación y su foto» solo si tiene (o empieza con) «Proponer cambios a su perfil».
 */
export function pistaDeFicha(puedeProponer: boolean): string {
  return puedeProponer ? 'Así su foto sale sola en el panel y podrá proponer cambios a su presentación y su foto.' : 'Así su foto sale sola en el panel.';
}
