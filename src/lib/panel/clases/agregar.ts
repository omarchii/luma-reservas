import { laHora, timeLabel } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import type { CuadroAbrir, HoraParaAbrir } from '@/lib/equipo/cuadro-abrir';
import { elDia } from './dia';
import { textoDeFallo } from './textos';

/*
 * «Agregar una clase» (spec 6.2, D-50 y D-55; bloque 6, `abrir6`): a cualquier hora en punto de 6:00 AM a 9:00 PM. El
 * horario de siempre es una ayuda: sus horas libres salen primero, con «De siempre»; «Otra hora» abre las demás. Las
 * tachadas las dice el servidor (`cuadroAbrirAction`); la pantalla solo suma las que el servidor rechazó mientras tanto.
 */

export const UNA_EXTRA = 'Una clase extra, a la hora que elijas';
export const SOLO_ESTA_VEZ = 'Es solo esta vez; el horario fijo va en Ajustes.';
const NO_SE_AGREGO = 'No se pudo agregar la clase.';
export const NO_SE_PUDO_AGREGAR = `${NO_SE_AGREGO} Vuelve a intentar.`;
/** Sin red no llegó respuesta (`intentar` da `null`): lo elegido se queda. */
export const SIN_RED_AL_AGREGAR = `${NO_SE_AGREGO} Revisa tu internet y vuelve a intentar.`;

/** Las horas de siempre que siguen libres, en orden: salen primero y la primera viene elegida. */
export const deSiempreLibres = (horas: readonly HoraParaAbrir[]) => horas.filter((h) => h.deSiempre && h.libre);

/** Lo que abre «Otra hora»: todas las demás, en orden, con las tachadas (una de siempre ya ocupada sale aquí, tachada). */
export const otrasHoras = (horas: readonly HoraParaAbrir[]) => horas.filter((h) => !(h.deSiempre && h.libre));

/** Las horas con las que el servidor rechazó después de leer el cuadro (otra persona agregó una a esa hora). */
export const conTachadas = (horas: readonly HoraParaAbrir[], tomadas: ReadonlySet<string>): HoraParaAbrir[] =>
  horas.map((h) => (tomadas.has(h.time) ? { ...h, libre: false } : h));

/** La hora con que abre: la del hueco de la semana si está libre; si no, la primera de siempre libre; si no, ninguna. */
export function horaInicial(horas: readonly HoraParaAbrir[], pedida?: string): string | null {
  if (pedida && horas.some((h) => h.time === pedida && h.libre)) return pedida;
  return deSiempreLibres(horas)[0]?.time ?? null;
}

/** «Otra hora» viene abierta si no queda ninguna de siempre libre o si la hora elegida no es de siempre. */
export function otraAbierta(horas: readonly HoraParaAbrir[], hora: string | null): boolean {
  const sie = deSiempreLibres(horas);
  return sie.length === 0 || (hora !== null && !sie.some((h) => h.time === hora));
}

/** Quién viene elegida: la del turno de esa hora (se parte a las 14:00); si nadie lo da, la del otro; si no, la primera. */
export function coachDelTurno(c: Pick<CuadroAbrir, 'manana' | 'tarde' | 'coaches'>, hora: string | null): string | null {
  const manana = (hora ? turnoDe(hora) : 'manana') === 'manana';
  return (manana ? (c.manana ?? c.tarde) : (c.tarde ?? c.manana)) ?? c.coaches[0]?.id ?? null;
}

export type QueDa = 'manana' | 'tarde' | 'todo' | null;
/** Qué da esa coach ese día (el sol y la luna en celular). */
export function queDa(c: Pick<CuadroAbrir, 'manana' | 'tarde'>, coachId: string): QueDa {
  const m = c.manana === coachId;
  const t = c.tarde === coachId;
  return m && t ? 'todo' : m ? 'manana' : t ? 'tarde' : null;
}
const TEXTO_DA = { manana: 'Da la mañana', tarde: 'Da la tarde', todo: 'Da todo el día', libre: 'Libre' } as const;
/** «Da la mañana», «Da la tarde», «Da todo el día» o «Libre» (computadora y lector de pantalla). */
export const textoDa = (d: QueDa) => TEXTO_DA[d ?? 'libre'];

/** El renglón de las tachadas, con «Otra hora» abierta (spec 3, tabla); antes, si no queda hora de siempre libre. */
export function pieTachadas(horas: readonly HoraParaAbrir[], esHoy: boolean): string {
  const sin = deSiempreLibres(horas).length === 0 ? 'Las horas de siempre ya tienen clase este día. ' : '';
  return `${sin}${esHoy ? 'Las tachadas ya pasaron o ya tienen clase.' : 'Las tachadas ya tienen clase.'}`;
}

/** Lo que oye el lector en una hora: la hora y, si está tachada, por qué. */
export const etiquetaHora = (h: HoraParaAbrir, esHoy: boolean) =>
  h.libre ? timeLabel(h.time) : `${timeLabel(h.time)}, ${esHoy ? 'ya pasó o ya hay clase' : 'ya hay clase'}`;

/**
 * Si el servidor dice que la hora ya no se puede (otra clase a esa hora: campo `time`; ya no se reserva o ya pasó), la
 * pantalla la tacha y la suelta. Si choca la coach («ya da otra clase a esa hora»), también: hay un solo salón, así que
 * su otra clase ocupa esa hora con cualquier coach (`abrirClase`, `clase-extra.ts`, revisa a la coach antes que el salón).
 */
export const tachaLaHora = (r: { message: string; field?: string }) =>
  r.field === 'time' || /^A esa hora ya no se puede reservar|^Esa hora ya pasó\.| ya da otra clase a esa hora\.$/.test(r.message);

/** «Listo. Ya hay clase el viernes 11 a las 8:00 PM con Cami.» («hoy» si es hoy). */
export const textoListoAgregar = (p: { dia: string; hoy: string; time: string; coach: string }) =>
  `Listo. Ya hay clase ${p.dia === p.hoy ? 'hoy' : `el ${elDia(p.dia)}`} a ${laHora(p.time)} con ${p.coach}.`;

/** El error de la hoja: el del servidor si dice qué pasó; si no, el de la hoja. `null`: no llegó respuesta (sin red). */
export const errorAlAgregar = (r: { message: string } | null) => (r ? textoDeFallo(r, NO_SE_PUDO_AGREGAR) : SIN_RED_AL_AGREGAR);

/** El aviso si cerraron la hoja mientras guardaba: siempre dice que la clase no se agregó. */
export function noSeAgrego(r: { message: string } | null): string {
  const t = errorAlAgregar(r);
  return t.startsWith(NO_SE_AGREGO) ? t : `${NO_SE_AGREGO} ${t}`;
}
