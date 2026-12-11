// En celular, la cuenta de una persona es una hoja encima de Permisos, pero son dos rutas: la lista se quita y detrás de la hoja
// se pinta otra vez. Aquí se guarda cómo estaba al tocar a la persona, para que detrás, y al cerrar, no brinque nada.

import { PERMISOS_HREF } from '@/lib/puestos/direccion';
import type { FilaPersona, PuestoEnPermisos } from './personas';

const CLAVE = 'luma-permisos-antes';

/** El filtro (`location.search`) y la altura a la que iba la lista. */
export type ListaAntes = { id: string; busqueda: string; alto: number };
/** Lo guardado: además, cuándo (la última vez que se tocó a la persona o que se vio su hoja). */
type Guardado = ListaAntes & { en: number };

/**
 * Cuánto vale lo guardado: lo justo para regresar a la hoja con Adelante del navegador. Pasado esto (tocar a alguien y
 * regresar antes de que su hoja salga, y días después entrar directo), detrás va la lista desde arriba y sin filtro.
 */
export const VALE_LO_GUARDADO_MS = 10 * 60_000;
/** Se tocó a alguien en esta misma carga de la página: quien entra directo (un enlace, otra pestaña) no trae lo de antes. */
let tocadaAqui = false;

function guardar(l: ListaAntes, ahora: number): void {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ ...l, en: ahora } satisfies Guardado));
  } catch {
    // Sin sessionStorage: detrás va la lista desde arriba y sin filtro.
  }
}

/** Al tocar a una persona en la lista del celular. Vive en la pestaña. */
export function recordarLista(id: string, ahora = Date.now()): void {
  tocadaAqui = true;
  guardar({ id, busqueda: window.location.search, alto: window.scrollY }, ahora);
}

/** ¿Esta página se acaba de recargar, aquí mismo? (No vale para lo que se navegó después dentro de ella.) */
function recargadaAqui(): boolean {
  try {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return n?.type === 'reload' && n.name === window.location.href;
  } catch {
    return false;
  }
}

/**
 * Cómo estaba la lista al tocar a esta persona: si se tocó en esta carga de la página y hace poco (también al regresar a
 * su hoja con Adelante), o si se recargó con la hoja abierta. Si no, null: detrás, la lista desde arriba y sin filtro.
 */
export function listaAntesDe(id: string, ahora = Date.now()): ListaAntes | null {
  try {
    const l = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Guardado | null;
    if (l?.id !== id || !((tocadaAqui && ahora - l.en <= VALE_LO_GUARDADO_MS) || recargadaAqui())) return null;
    return { id: l.id, busqueda: l.busqueda, alto: l.alto };
  } catch {
    return null;
  }
}

/** Su hoja se está viendo: lo guardado vuelve a contar desde ahora (para regresar a ella con Adelante). */
export function seVeLaHoja(antes: ListaAntes | null, ahora = Date.now()): void {
  if (antes) guardar(antes, ahora);
}

/** Lo que se ve detrás de la hoja: al cerrarla, es lo que sigue a la vista mientras la lista de verdad llega. */
type Detras = { filas: FilaPersona[]; puestos: PuestoEnPermisos[]; busqueda: string; alto: number };
let detras: Detras | null = null;
/** Cuándo se cerró la hoja hacia Permisos, o cuándo se fue su Cargando; null mientras sigue abierta o cargando. */
let soltadoEn: number | null = null;
/** El Cargando de Permisos está a la vista: mientras, lo de detrás no caduca (la red puede ser lenta). */
let cargando = false;
/** Lo que espera Permisos con lo de detrás. Si no llega (falló), pasado esto ya no se usa: otra entrada no pinta la lista vieja. */
export const ESPERA_DE_DETRAS_MS = 10_000;

/** Al cerrar la hoja: si ya no se va a Permisos (se cerró hacia otro lado), no queda nada; si sí, empieza a contar. */
export function soltarSiNoEsPermisos(): void {
  if (window.location.pathname !== PERMISOS_HREF) detras = null;
  else soltadoEn ??= Date.now();
}

/** Se pintó detrás de una hoja; regresa su limpieza (para `useLayoutEffect`). */
export function marcarDetras(d: Detras): () => void {
  detras = d;
  soltadoEn = null;
  return soltarSiNoEsPermisos;
}

/** El Cargando de Permisos se montó; regresa su limpieza: al irse, los 10 s empiezan otra vez. */
export function mientrasCarga(): () => void {
  cargando = true;
  return () => {
    cargando = false;
    if (soltadoEn !== null) soltadoEn = Date.now();
  };
}

/** Lo que se veía detrás de la hoja que se acaba de cerrar; null si no se viene de ahí, o si ya pasó mucho. */
export function loDeDetras(ahora = Date.now()): Detras | null {
  if (detras && !cargando && soltadoEn !== null && ahora - soltadoEn > ESPERA_DE_DETRAS_MS) detras = null;
  return detras;
}

/** La lista de verdad ya está: sigue a la altura de la que se veía, y lo de detrás ya no hace falta. */
export function llegarDeDetras(): void {
  if (detras && window.scrollY !== detras.alto) window.scrollTo(0, detras.alto);
  detras = null;
}
