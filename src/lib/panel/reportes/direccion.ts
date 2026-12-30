import { lunesDe } from '@/lib/booking/time';
import { periodoDe, type Periodo, type Seleccion } from '@/lib/reportes/periodo-fechas';

/*
 * La dirección de los reportes con periodo (Clases y Paquetes): `?semana=2027-03-08`, `?mes=2027-02` o
 * `?desde=2027-02-15&hasta=2027-03-05`. Sin nada, o si no se entiende, es este mes. Se puede importar desde el navegador.
 */

type Parametros = Record<string, string | string[] | undefined>;

const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Lo que pide la dirección, sin revisar si sus fechas existen (eso lo hace `periodoDe`); null si no pide nada. */
function seleccionDe(sp: Parametros): Seleccion | null {
  const [semana, mes, desde, hasta] = [sp.semana, sp.mes, sp.desde, sp.hasta].map(primero);
  if (semana) return { tipo: 'semana', dia: semana };
  if (mes) return { tipo: 'mes', dia: `${mes}-01` };
  return desde && hasta ? { tipo: 'fechas', desde, hasta } : null;
}

export function leerPeriodo(sp: Parametros, hoy: string): Periodo {
  const s = seleccionDe(sp);
  // El mes de hoy siempre se entiende.
  return (s && periodoDe(s, hoy)) ?? periodoDe({ tipo: 'mes', dia: hoy }, hoy)!;
}

/** El mismo periodo, la misma clave: para saber si ya es el que se ve y para que lo nuevo entre como nuevo. */
export const clavePeriodo = (p: Periodo): string => `${p.tipo} ${p.desde} ${p.fin}`;

/** Lo que hay que pedir para volver a tener ese periodo: completo, aunque vaya en curso. */
export const seleccionDePeriodo = ({ tipo, desde, fin }: Periodo): Seleccion => (tipo === 'fechas' ? { tipo, desde, hasta: fin } : { tipo, dia: desde });

function consulta(s: Seleccion): string {
  if (s.tipo === 'fechas') return `?desde=${s.desde}&hasta=${s.hasta}`;
  return s.tipo === 'semana' ? `?semana=${lunesDe(s.dia)}` : `?mes=${s.dia.slice(0, 7)}`;
}

/** null: sin periodo en la dirección, o sea este mes, sea cual sea el día en que se abra. */
export const hrefReporte = (parte: 'clases' | 'paquetes', s: Seleccion | null): string => `/panel/reportes/${parte}${s ? consulta(s) : ''}`;
