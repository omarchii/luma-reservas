import type { NoSeBajo } from '@/lib/panel/reportes/bajar-excel';
import type { Bajada } from '@/lib/reportes/bajadas';

/* «Bajar a Excel» y «Bajar todo» en el muestrario: los estados y los datos inventados del dibujo (rep-r-esc.js, puntos 9 y 10). */

const TOPE: NoSeBajo = { tipo: 'tope', texto: 'Ya bajaste 20 archivos en esta hora. Podrás bajar otro a las 12:05 PM.' };

/** Lo de Clases: preparando, el aviso que sale o con «Ver como». */
export const BAJA: Record<string, { preparando?: true; aviso?: { tipo: 'listo' } | NoSeBajo; verComo?: true }> = {
  baja: {},
  'baja-prep': { preparando: true },
  'baja-listo': { aviso: { tipo: 'listo' } },
  'baja-error': { aviso: { tipo: 'fallo' } },
  'baja-tope': { aviso: TOPE },
  'como-clases': { verComo: true },
};

const VECES: Bajada[] = [
  ['Ximena', 'Clases, febrero', 'Ayer, 6:40 PM'],
  ['Mary Tere', 'Todos los datos', '3 de marzo'],
  ['Ximena', 'Alumnas', '1 de marzo'],
  ['Ximena', 'Paquetes, enero', '1 de marzo'],
  ['Mary Tere', 'Todos los datos', '2 de febrero'],
].map(([quien, que, cuando], i) => ({ id: String(i), quien, foto: null, que, cuando }));

/** La hoja de la portada. */
export const TODO: Record<string, { veces: Bajada[]; preparando?: true; noSeBajo?: NoSeBajo }> = {
  todo: { veces: VECES },
  'todo-prep': { veces: VECES, preparando: true },
  'todo-error': { veces: VECES, noSeBajo: { tipo: 'fallo' } },
  'todo-tope': { veces: VECES, noSeBajo: TOPE },
  'todo-permiso': { veces: VECES, noSeBajo: { tipo: 'permiso', texto: 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.' } },
  'todo-sin': { veces: [] },
};
