import type { CoachView } from '@/lib/alumna/horario';
import { addDays, daysBetween, laHora } from '@/lib/booking/time';
import { elDia } from './dia';
import { sinDetalle, sinInternet, textoDeFallo } from './textos';
import type { VentanaDeDias } from './ventana';

/* Abrir y volver a cerrar una sola clase desde Clases (crítica 1, F1; dibujo, vuelta 2: `c1cAbre`, `c1cCierra`, c1-c.js:62-77). Puro. */

/** Lo que la hoja necesita de la clase, venga del día (`ClaseEquipo`) o de la semana (`ClaseDeLaSemana`). */
export type ClaseSola = { id: string; dia: string; time: string; coach: CoachView };
export type TipoClaseSola = 'abrir-clase' | 'cerrar-clase';

/**
 * Qué hace tocar una clase: entrar (como siempre), preguntar «¿Abrir solo esta clase?» o «¿Cerrar esta clase?». Solo quien abre
 * días (`puedeAbrirClases`) y solo en un día que las alumnas aún no ven. Una cancelada, o una abierta sola con alguien dentro,
 * entra como siempre: ahí se usa «Cancelar la clase» (vuelta 2, punto 4).
 */
export function alTocarLaClase(c: { status: string; abiertaSola: boolean; cerrable: boolean }, diaSinAbrir: boolean, puedeAbrir: boolean): 'entrar' | 'abrir' | 'cerrar' {
  if (!puedeAbrir || !diaSinAbrir || c.status !== 'programada') return 'entrar';
  if (!c.abiertaSola) return 'abrir';
  return c.cerrable ? 'cerrar' : 'entrar';
}

/** «jueves 17 a las 6:00 PM», sin partir la hora (`c1cHr`). */
const cuando = (c: Pick<ClaseSola, 'dia' | 'time'>) => `${elDia(c.dia)} a ${laHora(c.time).replaceAll(' ', '\u00a0')}`;

/** El «Listo» de cada hoja (`c1cListoA`, `c1cListoC`). */
export const textoListoClaseSola = (tipo: TipoClaseSola, c: Pick<ClaseSola, 'dia' | 'time'>) =>
  tipo === 'abrir-clase' ? `Listo. Ya pueden reservar el ${cuando(c)}.` : `Listo. Se cerró la clase del ${cuando(c)}.`;

/** El renglón de «¿Cerrar esta clase?»: cuándo se abre con su día (el mismo día que el «Se abre el …» de la semana, `abreEl`). */
export const seAbreSola = (dia: string, v: Pick<VentanaDeDias, 'hoy' | 'vistaHasta'>) => `Se abre sola el ${elDia(addDays(dia, -daysBetween(v.hoy, v.vistaHasta)))}.`;

/** El error en la hoja: lo que dijo el servidor; sin red o sin decir qué pasó, el del dibujo. */
export const noSeGuardoClaseSola = (tipo: TipoClaseSola, r: { message: string } | null) =>
  textoDeFallo(r, sinInternet(tipo === 'abrir-clase' ? 'No se pudo abrir' : 'No se pudo cerrar'));

/** El mismo, en un aviso, si la hoja se cerró mientras guardaba: ahí ya no se ve de qué clase era. */
export function noSeGuardoClaseSolaEl(tipo: TipoClaseSola, c: Pick<ClaseSola, 'dia' | 'time'>, r: { message: string } | null): string {
  const no = `No se pudo ${tipo === 'abrir-clase' ? 'abrir' : 'cerrar'} la clase del ${cuando(c)}`;
  return r && !sinDetalle(r.message) ? `${no}. ${r.message}` : sinInternet(no);
}
