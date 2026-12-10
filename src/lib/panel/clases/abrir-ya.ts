import { diaCorto, elDia, intermediosDe, juntar } from './dia';
import { sinDetalle, sinInternet, textoDeFallo } from './textos';
import type { VentanaDeDias } from './ventana';

/* Lo que dice «Abrir ya» (`dias6`, p6-linea.js:139-147; spec 6.2). Puro. */

/** Los días de una frase corta no se parten («Mié 16»). */
const enterito = (s: string) => s.replace(' ', '\u00a0');

/** La pregunta, los días que van antes (solo si los hay) y lo que dice el boleto. */
export function textosAbrirYa(dia: string, v: Pick<VentanaDeDias, 'vistaHasta' | 'abiertosAntes' | 'descansa' | 'descansosConClase'>): { titulo: string; antes: string | undefined; etiqueta: string; dias: string } {
  const antes = intermediosDe(dia, v);
  const varios = antes.length > 1;
  return {
    titulo: `¿Abrir ya el ${elDia(dia)}?`,
    antes: antes.length > 0 ? `También se ${varios ? 'abren' : 'abre'} el ${juntar(antes.map(elDia))}, que ${varios ? 'van' : 'va'} antes.` : undefined,
    etiqueta: antes.length > 0 ? 'Se abren hoy' : 'Se abre hoy',
    dias: juntar([...antes, dia].map(diaCorto).map(enterito)),
  };
}

export const textoListoAbrirYa = (dia: string) => `Listo. Las alumnas ya pueden reservar hasta el ${elDia(dia)}.`;

/** El error en la hoja: lo que dijo el servidor («Ese día aún no tiene clases: se arman hasta el 23 dic.»); si no dijo, el del dibujo. */
export const noSeAbrio = (r: { message: string } | null) => textoDeFallo(r, sinInternet('No se pudo abrir'));
/** El mismo, en un aviso, si la hoja se cerró mientras guardaba: ahí ya no se ve de qué día. */
export function noSeAbrioEl(dia: string, r: { message: string } | null): string {
  const no = `No se pudo abrir el ${elDia(dia)}`;
  return r && !sinDetalle(r.message) ? `${no}. ${r.message}` : sinInternet(no);
}
