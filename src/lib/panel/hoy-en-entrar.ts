import { addDays, studioDate, studioInstant, studioTime, timeLabel, weekdayOf } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';

/*
 * La barra de horarios de Entrar, en computadora (dibujo `regla` y `PCS.login`, fuente/libre-d.js:81-95 y 122; bloque 12).
 * Puro: lo arma el servidor para el HTML y el navegador cada minuto (`src/app/entrar/hoy-del-estudio.tsx`).
 */

/** Una clase de hoy: su hora de Cancún «HH:MM» y cuánto dura. Nada más: Entrar no tiene sesión. */
export type ClaseDeHoy = { hora: string; minutos: number };

/** Una hora de la barra: ya pasó, es la de ahora (con cuánto lleva, de 0 a 100) o todavía no empieza. `n`: su lugar en el día. */
export type Tramo = { etiqueta: string; estado: 'ya' | 'va' | 'viene'; avance: number | null; n: number };

export type BarraDeHoy = {
  /** «Hoy, miércoles 9 de diciembre». */
  fecha: string;
  manana: Tramo[];
  tarde: Tramo[];
  /** Sin clases en todo el día, no van las horas: solo «Hoy el estudio descansa.». */
  hayClases: boolean;
  /** «8», «52», «AM»: los dos puntos los pone la pantalla (parpadean). */
  reloj: { hora: string; minutos: string; sufijo: 'AM' | 'PM' };
  frase: string;
};

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
const enMinutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/** «8 min», «1 h», «1 h 5 min» (`falta`, libre-d.js:84). */
export function falta(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/** El último minuto del día de Cancún `dia`: la barra no pasa de ahí mientras llegan las clases del día nuevo. */
export const finDelDia = (dia: string) => studioInstant(addDays(dia, 1), '00:00').getTime() - 60_000;

/** La barra a esa hora, con las clases de su día (libre-d.js:85-95). La mañana, antes de las 14:00 (`turnoDe`). */
export function barraDeHoy(clases: readonly ClaseDeHoy[], ahora: Date): BarraDeHoy {
  const dia = studioDate(ahora);
  const hhmm = studioTime(ahora);
  const H = Number(hhmm.slice(0, 2));
  const M = Number(hhmm.slice(3, 5));
  const now = H * 60 + M;
  const todas = clases.map((c) => ({ ...c, inicio: enMinutos(c.hora), fin: enMinutos(c.hora) + c.minutos })).sort((a, b) => a.inicio - b.inicio);
  const va = todas.find((c) => now >= c.inicio && now < c.fin);
  const sig = todas.find((c) => c.inicio > now);
  const tramos = todas.map((c, n) => ({
    turno: turnoDe(c.hora),
    tramo: {
      etiqueta: timeLabel(c.hora),
      estado: c === va ? 'va' : now >= c.fin ? 'ya' : 'viene',
      avance: c === va ? Math.round(((now - c.inicio) / c.minutos) * 100) : null,
      n,
    } satisfies Tramo,
  }));
  const del = (turno: 'manana' | 'tarde') => tramos.filter((t) => t.turno === turno).map((t) => t.tramo);
  const frase = !todas.length
    ? 'Hoy el estudio descansa.'
    : va
      ? sig
        ? `Hay clase ahora. La siguiente empieza en ${falta(sig.inicio - now)}.`
        : 'Hay clase ahora: es la última de hoy.'
      : sig
        ? `La siguiente clase empieza en ${falta(sig.inicio - now)}.`
        : 'Las clases de hoy ya terminaron.';
  return {
    fecha: `Hoy, ${DIAS[weekdayOf(dia)]} ${Number(dia.slice(8, 10))} de ${MESES[Number(dia.slice(5, 7)) - 1]}`,
    manana: del('manana'),
    tarde: del('tarde'),
    hayClases: todas.length > 0,
    reloj: { hora: String(H % 12 || 12), minutos: String(M).padStart(2, '0'), sufijo: H < 12 ? 'AM' : 'PM' },
    frase,
  };
}
