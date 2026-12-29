import { addDays, dayMonth, daysBetween } from '@/lib/booking/time';
import { MESES, diaDeMes } from '@/lib/fechas-es';
import type { RenglonAlumna } from '@/lib/reportes/alumnas';
import type { ReporteClases } from '@/lib/reportes/clases';
import type { RenglonRenovacion } from '@/lib/reportes/paquetes';
import { mesDe, type Periodo, type Rango } from '@/lib/reportes/periodo-fechas';
import { capitalizar, plural } from '@/lib/text';

/*
 * Lo que dicen las pantallas de Reportes, como en el dibujo aprobado el 2026-12-28. Puro: se puede importar desde el
 * navegador. `hoy` es el día de Cancún (`studioDate(now)`).
 */

/**
 * Todo mes y todo día pasa por aquí. Falta dibujo: cómo se dice uno de otro año («diciembre» de 2026 visto en enero de
 * 2027). Mientras, sale sin su año.
 */
const conAno: (texto: string, dia: string, hoy: string) => string = (texto) => texto;

const mes = (iso: string, hoy: string) => conAno(MESES[Number(iso.slice(5, 7)) - 1], iso, hoy);
const dia = (iso: string, hoy: string) => conAno(diaDeMes(iso), iso, hoy);
const diaCorto = (iso: string, hoy: string) => conAno(dayMonth(iso), iso, hoy);

/** «Del 1 al 12 de marzo», «Del 15 de febrero al 5 de marzo». A media frase («Ver del 15…»), en minúsculas. */
export const delAl = ({ desde, hasta }: Rango, hoy: string): string =>
  `Del ${desde.slice(0, 7) === hasta.slice(0, 7) ? Number(desde.slice(8)) : dia(desde, hoy)} al ${dia(hasta, hoy)}`;

/** Para el botón: «Esta semana», «Este mes», «Febrero», «15 feb a 5 mar». Una semana que ya pasó va por sus fechas. */
export function nombrePeriodo(p: Periodo, hoy: string): string {
  if (p.tipo === 'mes') return p.enCurso ? 'Este mes' : capitalizar(mes(p.desde, hoy));
  if (p.tipo === 'semana' && p.enCurso) return 'Esta semana';
  return `${diaCorto(p.desde, hoy)} a ${diaCorto(p.fin, hoy)}`;
}

/** El renglón bajo el título: «Del 1 al 12 de marzo, hasta hoy». */
export const renglonPeriodo = (p: Periodo, hoy: string): string => `${delAl(p, hoy)}${p.enCurso ? ', hasta hoy' : ''}`;

/** «En febrero», «La semana pasada», «Del 27 de enero al 14 de febrero». Si no se compara, la pantalla no lo llama. */
export function conQueSeCompara(p: Periodo, hoy: string): string {
  if (p.tipo === 'mes') return `En ${mes(p.anterior.desde, hoy)}`;
  return p.tipo === 'semana' && p.enCurso ? 'La semana pasada' : delAl(p.anterior, hoy);
}

/** En las listas de Paquetes: «este mes», «febrero», «esta semana», «esas fechas». */
export function periodoEnLista(p: Periodo, hoy: string): string {
  if (p.tipo === 'mes') return p.enCurso ? 'este mes' : mes(p.desde, hoy);
  return p.tipo === 'semana' && p.enCurso ? 'esta semana' : 'esas fechas';
}

/** La ocupación en palabras, con el porcentaje en enteros: «De cada 10 lugares, se llenaron casi 8.» */
export function frase(pct: number): string {
  const [n, resto] = [Math.floor(pct / 10), pct % 10];
  const cuantos = resto === 0 ? n : resto <= 3 ? `poco más de ${n}` : resto >= 7 ? `casi ${n + 1}` : `entre ${n} y ${n + 1}`;
  return `De cada 10 lugares, se llenaron ${cuantos}.`;
}

/** La flecha de una comparación; null si los dos son iguales. */
export const flecha = (antes: number, ahora: number): 'sube' | 'baja' | null => (ahora > antes ? 'sube' : ahora < antes ? 'baja' : null);

/** «16 clases, le quedan 9»; con el Ilimitado, solo su nombre. */
const paqueteYSaldo = ({ paquete, leQuedan }: Pick<RenglonAlumna, 'paquete' | 'leQuedan'>) =>
  leQuedan === null ? paquete : `${paquete}, ${leQuedan === 1 ? 'le queda' : 'le quedan'} ${leQuedan}`;

/** «Desde el 8 de febrero · 16 clases, le quedan 9». */
export const renglonSinVenir = (a: Pick<RenglonAlumna, 'desde' | 'paquete' | 'leQuedan'>, hoy: string): string => `Desde el ${dia(a.desde, hoy)} · ${paqueteYSaldo(a)}`;

/** «Desde el 10 de febrero · tuvo 8 clases». */
export const renglonNoHaVuelto = (a: Pick<RenglonAlumna, 'desde' | 'paquete'>, hoy: string): string => `Desde el ${dia(a.desde, hoy)} · tuvo ${a.paquete}`;

/** «Vence mañana · 12 clases, le quedan 5». */
export function renglonVence(a: Pick<RenglonAlumna, 'desde' | 'paquete' | 'leQuedan'>, hoy: string): string {
  const faltan = daysBetween(hoy, a.desde);
  const cuando = faltan === 0 ? 'hoy' : faltan === 1 ? 'mañana' : `el ${dia(a.desde, hoy)}`;
  return `Vence ${cuando} · ${paqueteYSaldo(a)}`;
}

/** «12 clases · se le acabó el 2 de marzo». */
export const renglonPaquete = (r: Pick<RenglonRenovacion, 'paquete' | 'fin'>, hoy: string): string => `${r.paquete} · se le acabó el ${dia(r.fin, hoy)}`;

/** «3 faltas · 1 cancelación tarde»: lo que está en cero no sale. */
export const renglonRepite = ({ faltas, tarde }: Pick<ReporteClases['quienRepite'][number], 'faltas' | 'tarde'>): string =>
  [faltas > 0 && plural(faltas, 'falta', 'faltas'), tarde > 0 && plural(tarde, 'cancelación tarde', 'cancelaciones tarde')].filter(Boolean).join(' · ');

/** El primer día en que `ultimoMesCompleto` da el mes de la primera clase: con 30 días y una de enero, el 3 de marzo. */
export const mesSeCompleta = (primeraClase: string, renuevaDias: number): string => addDays(mesDe(primeraClase).hasta, renuevaDias + 1);

/** Con el estudio recién abierto: «Enero se completa el 3 de marzo.» */
export const renglonSeCompleta = (primeraClase: string, renuevaDias: number, hoy: string): string =>
  `${capitalizar(mes(primeraClase, hoy))} se completa el ${dia(mesSeCompleta(primeraClase, renuevaDias), hoy)}.`;
