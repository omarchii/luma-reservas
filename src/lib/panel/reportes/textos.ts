import { MONTHS, addDays, dayMonth, daysBetween } from '@/lib/booking/time';
import { MESES, diaDeMes, fechaLarga } from '@/lib/fechas-es';
import type { RenglonAlumna } from '@/lib/reportes/alumnas';
import type { ReporteClases } from '@/lib/reportes/clases';
import type { RenglonRenovacion } from '@/lib/reportes/paquetes';
import { mesDe, type Periodo, type Rango } from '@/lib/reportes/periodo-fechas';
import { capitalizar, joinEs, plural } from '@/lib/text';

/*
 * Lo que dicen las pantallas de Reportes, como en el dibujo aprobado el 2026-12-28 y su vuelta chica del 29. Puro: se puede importar desde el
 * navegador. `hoy` es el día de Cancún (`studioDate(now)`).
 */

const ano = (iso: string) => iso.slice(0, 4);
/** El año solo se dice si no es el de hoy. */
const conAno = (texto: string, iso: string, hoy: string) => (ano(iso) === ano(hoy) ? texto : `${texto} de ${ano(iso)}`);
const mes = (iso: string, hoy: string) => conAno(MESES[Number(iso.slice(5, 7)) - 1], iso, hoy);
const dia = (iso: string, hoy: string) => conAno(diaDeMes(iso), iso, hoy);

type Escribe = { dia: (iso: string) => string; conSuAno: (iso: string) => string };
const LARGO: Escribe = { dia: diaDeMes, conSuAno: (iso) => `${diaDeMes(iso)} de ${ano(iso)}` };
const CORTO: Escribe = { dia: dayMonth, conSuAno: (iso) => `${dayMonth(iso)} ${ano(iso)}` };

/** Las dos puntas; null si son el mismo día. El año va una vez al final, o en las dos si cruza; el mes, una vez si es el mismo. */
function puntas({ desde, hasta }: Rango, hoy: string, { dia, conSuAno }: Escribe): { del: string | null; al: string } {
  if (ano(desde) !== ano(hasta)) return { del: conSuAno(desde), al: conSuAno(hasta) };
  const al = ano(hasta) === ano(hoy) ? dia(hasta) : conSuAno(hasta);
  if (desde === hasta) return { del: null, al };
  return { del: desde.slice(0, 7) === hasta.slice(0, 7) ? `${Number(desde.slice(8))}` : dia(desde), al };
}

/** «Del 1 al 12 de marzo», «Del 15 de febrero al 5 de marzo», «El 5 de marzo». A media frase («Ver del 15…»), en minúsculas. */
export function delAl(r: Rango, hoy: string): string {
  const { del, al } = puntas(r, hoy, LARGO);
  return del === null ? `El ${al}` : `Del ${del} al ${al}`;
}

/** Para el botón: «Esta semana», «Este mes», «Febrero», «15 feb a 5 mar», «5 mar». Una semana que ya pasó va por sus fechas. */
export function nombrePeriodo(p: Periodo, hoy: string): string {
  if (p.tipo === 'mes') return p.enCurso ? 'Este mes' : capitalizar(mes(p.desde, hoy));
  if (p.tipo === 'semana' && p.enCurso) return 'Esta semana';
  const { del, al } = puntas({ desde: p.desde, hasta: p.fin }, hoy, CORTO);
  return del === null ? al : `${del} a ${al}`;
}

/** El renglón bajo el título: «Del 1 al 12 de marzo, hasta hoy»; con un solo día, «Hoy, lunes 1 de marzo» o «Viernes 5 de marzo». */
export function renglonPeriodo(p: Periodo, hoy: string): string {
  if (p.desde !== p.hasta) return `${delAl(p, hoy)}${p.enCurso ? ', hasta hoy' : ''}`;
  return p.enCurso ? `Hoy, ${fechaLarga(hoy)}` : capitalizar(conAno(fechaLarga(p.desde), p.desde, hoy));
}

/** «En febrero», «La semana pasada», «Del 27 de enero al 14 de febrero», «El 4 de marzo». Si no se compara, la pantalla no lo llama. */
export function conQueSeCompara(p: Periodo, hoy: string): string {
  if (p.tipo === 'mes') return `En ${mes(p.anterior.desde, hoy)}`;
  return p.tipo === 'semana' && p.enCurso ? 'La semana pasada' : delAl(p.anterior, hoy);
}

/** En las listas de Paquetes: «este mes», «febrero», «esta semana», «esas fechas», «ese día». */
export function periodoEnLista(p: Periodo, hoy: string): string {
  if (p.tipo === 'mes') return p.enCurso ? 'este mes' : mes(p.desde, hoy);
  if (p.tipo === 'semana' && p.enCurso) return 'esta semana';
  return p.desde === p.fin ? 'ese día' : 'esas fechas';
}

/** Un mes para escoger: `dia`, su día 1; `corto`, «Ene», el de su botón en «Otro mes». */
export type MesParaEscoger = { dia: string; nombre: string; corto: string };
/** Hasta cuántos meses caben en la lista, y cuántos se quedan en ella si no caben. */
const [MESES_CABEN, MESES_SI_NO] = [4, 3];

/**
 * Los meses anteriores de la hoja del periodo; `meses` viene del más reciente al más viejo. Si no caben, los que siguen van
 * en «Otro mes», con todos: los años del más nuevo al más viejo y, en cada uno, de enero a diciembre.
 */
export function mesesParaEscoger(meses: readonly string[], hoy: string): { lista: MesParaEscoger[]; otroMes: { ano: string; meses: MesParaEscoger[] }[] | null } {
  const todos = meses.map((iso): MesParaEscoger => ({ dia: iso, nombre: capitalizar(mes(iso, hoy)), corto: capitalizar(MONTHS[Number(iso.slice(5, 7)) - 1]) }));
  if (todos.length <= MESES_CABEN) return { lista: todos, otroMes: null };
  // Sin `Map.groupBy`: corre en el navegador y Safari no lo tiene antes de 17.4.
  const anos = [...new Set(todos.map((m) => ano(m.dia)))];
  return {
    lista: todos.slice(0, MESES_SI_NO),
    otroMes: anos.map((a) => ({ ano: a, meses: todos.filter((m) => ano(m.dia) === a).reverse() })),
  };
}

/** Clases, cuando el periodo no tiene ninguna. */
export const sinClases = (p: Periodo): string => (p.enCurso ? 'Todavía no hay clases dadas.' : 'No hubo clases en estas fechas.');

/** «El estudio canceló 12 clases.» */
export const estudioCancelo = (n: number): string => `El estudio canceló ${plural(n, 'clase', 'clases')}.`;

/** Quién dio una hora: «Andy», «Andy y José», «3 coaches». */
export const quienDio = (coaches: readonly string[]): string => (coaches.length > 2 ? `${coaches.length} coaches` : joinEs(coaches));

/** «6 paquetes todavía a tiempo». */
export const paquetesATiempo = (n: number): string => `${n === 0 ? 'Ningún paquete' : plural(n, 'paquete', 'paquetes')} todavía a tiempo`;

/** Las que no llevan «en» en esas frases (usuario, 2026-12-29). */
const SIN_EN = ['este mes', 'esta semana', 'ese día'];
/** Al final de una frase: «en enero», «en esas fechas», «este mes». */
function cuandoFue(p: Periodo, hoy: string): string {
  const cuando = periodoEnLista(p, hoy);
  return SIN_EN.includes(cuando) ? cuando : `en ${cuando}`;
}
/** «Ningún paquete se acabó en enero.» */
export const ningunoSeAcabo = (p: Periodo, hoy: string): string => `Ningún paquete se acabó ${cuandoFue(p, hoy)}.`;
/** «Nadie tomó su clase muestra en enero.» */
export const nadieTomoMuestra = (p: Periodo, hoy: string): string => `Nadie tomó su clase muestra ${cuandoFue(p, hoy)}.`;

/** La ocupación en palabras, con el porcentaje en enteros: «De cada 10 lugares, se llenaron casi 8.» Hasta 3 %, si alguien vino, «se llenó menos de 1» (usuario, 2026-12-29), también con el 0 % que sale de redondear (2026-12-30). */
export function frase(pct: number, vinieron: number): string {
  if (vinieron > 0 && pct <= 3) return 'De cada 10 lugares, se llenó menos de 1.';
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
