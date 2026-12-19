import { diaCorto, elDia, intermediosDe, juntar } from './dia';
import { sinDetalle, sinInternet, textoDeFallo } from './textos';
import type { VentanaDeDias } from './ventana';

/* Lo que dice «Abrir ya» (`dias6`, p6-linea.js:139-147; spec 6.2; crítica 1, vuelta 2, `c1cYa`, c1-c.js:116-131). Puro. */

/** «Solo el jueves 17» abre ese día; «Desde el miércoles 16», también los de antes que las alumnas aún no ven. */
export type CualAbrir = 'solo' | 'desde';

/** Los días de una frase corta no se parten («Mié 16»). */
const enterito = (s: string) => s.replace(' ', '\u00a0');
/** Cuántos días abre el botón (`C1CNU`, c1-c.js:117); más de siete, en número. */
const CUANTOS = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete'];

/**
 * La pregunta, la pista (solo si hay días sin abrir antes; el domingo de descanso sin clases no cuenta, `intermediosDe`), lo
 * que dice la caja y el botón, según lo elegido. Hasta tres días se nombran; con más, «Del mié 16 al mar 22», con «al»
 * pegado al último día (c1-c.js:124).
 */
export function textosAbrirYa(
  dia: string,
  v: Pick<VentanaDeDias, 'vistaHasta' | 'abiertosAntes' | 'descansa' | 'descansosConClase'>,
  cual: CualAbrir = 'solo',
): { titulo: string; pista: { solo: string; desde: string } | null; etiqueta: string; dias: string; boton: string } {
  const antes = intermediosDe(dia, v);
  const L = cual === 'desde' ? [...antes, dia] : [dia];
  const chico = (f: string) => enterito(diaCorto(f).toLowerCase());
  return {
    titulo: `¿Abrir ya el ${elDia(dia)}?`,
    pista: antes.length > 0 ? { solo: `Solo el ${elDia(dia)}`, desde: `Desde el ${elDia(antes[0])}` } : null,
    etiqueta: L.length > 1 ? 'Se abren hoy' : 'Se abre hoy',
    dias: L.length > 3 ? `Del ${chico(L[0])} al\u00a0${chico(dia)}` : juntar(L.map(diaCorto).map(enterito)),
    boton: L.length > 1 ? `Abrir los ${CUANTOS[L.length] ?? L.length} días` : `Abrir el ${elDia(dia)}`,
  };
}

/** El «Listo»: «hasta el …» si abrió también los de antes (y en la semana, `textoListoSemana`); si no, ese día. */
export const textoListoAbrirYa = (dia: string, hasta = true) => `Listo. Las alumnas ya pueden reservar ${hasta ? 'hasta el' : 'el'} ${elDia(dia)}.`;

/** El error en la hoja: lo que dijo el servidor («Ese día aún no tiene clases: se arman hasta el 23 dic.»); si no dijo, el del dibujo. */
export const noSeAbrio = (r: { message: string } | null) => textoDeFallo(r, sinInternet('No se pudo abrir'));
/** El mismo, en un aviso, si la hoja se cerró mientras guardaba: ahí ya no se ve de qué día. */
export function noSeAbrioEl(dia: string, r: { message: string } | null): string {
  const no = `No se pudo abrir el ${elDia(dia)}`;
  return r && !sinDetalle(r.message) ? `${no}. ${r.message}` : sinInternet(no);
}
