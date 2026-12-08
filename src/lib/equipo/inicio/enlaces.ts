import type { Filtro } from '../senas';

/*
 * A dónde lleva el Inicio. Contrato con Clases (spec parte 1, 6.2): no se cambia; estas direcciones se guardan en
 * `notification.href` (avisos de la coach), y cambiarlas pediría migrar datos.
 */
export const hrefDelDia = (localDate: string) => `/panel/clases?dia=${localDate}`;
export const hrefDeClase = (c: { id: string; localDate: string }) => `${hrefDelDia(c.localDate)}&clase=${c.id}`;
export const hrefDeFiltro = (f: Filtro) => `/panel/alumnas?filtro=${f}`;
