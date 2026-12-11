// En celular, la cuenta de una persona es una hoja encima de Permisos, pero son dos rutas: la lista se quita y detrás de la hoja
// se pinta otra vez. Aquí se guarda cómo estaba al tocar a la persona, para que detrás, y al cerrar, no brinque nada.

import { PERMISOS_HREF } from '@/lib/puestos/direccion';
import type { FilaPersona, PuestoEnPermisos } from './personas';

const CLAVE = 'luma-permisos-antes';

/** El filtro (`location.search`) y la altura a la que iba la lista. */
export type ListaAntes = { id: string; busqueda: string; alto: number };

/** Al tocar a una persona en la lista del celular. Vive en la pestaña: recargar con la hoja abierta no lo pierde. */
export function recordarLista(id: string): void {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ id, busqueda: window.location.search, alto: window.scrollY } satisfies ListaAntes));
  } catch {
    // Sin sessionStorage: detrás va la lista desde arriba y sin filtro.
  }
}

/**
 * Cómo estaba la lista al tocar a esta persona; null si se llegó por otro lado. Solo dura mientras su hoja está abierta
 * (`guardarMientrasSeVe`): días después, llegar a ella desde el buscador no trae el filtro ni la altura de entonces.
 */
export function listaAntesDe(id: string): ListaAntes | null {
  try {
    const l = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as ListaAntes | null;
    return l?.id === id ? l : null;
  } catch {
    return null;
  }
}

/**
 * Mientras se ve la hoja, lo guardado se queda (recargar con ella abierta no lo pierde: React no limpia al recargar); al
 * cerrarla o irse a otro lado, se borra. Se vuelve a escribir al montarse por el doble montaje de React en desarrollo.
 */
export function guardarMientrasSeVe(antes: ListaAntes | null): () => void {
  try {
    if (antes) sessionStorage.setItem(CLAVE, JSON.stringify(antes));
  } catch {
    // Sin sessionStorage no hay nada que guardar.
  }
  return () => {
    try {
      sessionStorage.removeItem(CLAVE);
    } catch {
      // Ídem.
    }
  };
}

/** Lo que se ve detrás de la hoja: al cerrarla, es lo que sigue a la vista mientras la lista de verdad llega. */
type Detras = { filas: FilaPersona[]; puestos: PuestoEnPermisos[]; busqueda: string; alto: number };
let detras: Detras | null = null;
/** Cuándo se cerró la hoja hacia Permisos; null mientras sigue abierta. */
let soltadoEn: number | null = null;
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

/** Lo que se veía detrás de la hoja que se acaba de cerrar; null si no se viene de ahí, o si ya pasó mucho. */
export function loDeDetras(ahora = Date.now()): Detras | null {
  if (detras && soltadoEn !== null && ahora - soltadoEn > ESPERA_DE_DETRAS_MS) detras = null;
  return detras;
}

/** La lista de verdad ya está: sigue a la altura de la que se veía, y lo de detrás ya no hace falta. */
export function llegarDeDetras(): void {
  if (detras && window.scrollY !== detras.alto) window.scrollTo(0, detras.alto);
  detras = null;
}
