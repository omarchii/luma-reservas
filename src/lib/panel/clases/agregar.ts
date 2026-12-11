import { laHora, timeLabel } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import type { CuadroAbrir, HoraParaAbrir } from '@/lib/equipo/cuadro-abrir';
import { elDia } from './dia';
import type { PorQueNo } from './horas';
import { sinInternet, textoDeFallo } from './textos';

/*
 * «Agregar una clase» (spec 6.2, D-50 y D-55; bloque 6, `abrir6`): a cualquier hora en punto de 6:00 AM a 9:00 PM. El
 * horario de siempre es una ayuda: sus horas libres salen primero, con «De siempre»; «Otra hora» abre las demás. Las
 * tachadas las dice el servidor (`cuadroAbrirAction`); la pantalla solo suma las que el servidor rechazó mientras tanto.
 */

/*
 * Bloque 8 (D-65): la hoja nueva usa la tira (`horas.ts`) y un solo renglón (`apoyo.ts`). `UNA_EXTRA`, `otrasHoras`,
 * `otraAbierta`, `pieTachadas` y `etiquetaHora` («De siempre | Otra hora» y la rejilla) solo siguen por la hoja de hoy: los
 * quita la tanda de pantallas.
 */
export const UNA_EXTRA = 'Una clase extra, a la hora que elijas';
export const SOLO_ESTA_VEZ = 'Es solo esta vez; el horario fijo va en Ajustes.';
const NO_SE_AGREGO = 'No se pudo agregar la clase';
export const NO_SE_PUDO_AGREGAR = `${NO_SE_AGREGO}. Vuelve a intentar.`;

/** Se fue el internet después de mandarla y el reintento choca en esa misma hora: pudo haberse guardado la primera vez. */
export const puedeSerLaTuya = (time: string) => `Ya hay clase a ${laHora(time)}: puede ser la que acabas de agregar. Revisa el día.`;
/** Sin horas de siempre libres (textos del usuario, 2026-12-11). Hoy, unas pudieron pasar sin tener clase. */
const SIN_HORAS = { hoy: 'Las horas del horario normal ya están ocupadas o ya pasaron. Elige otra.', otroDia: 'Las horas del horario normal ya tienen clase. Elige otra.' } as const;

/** Las horas de siempre que siguen libres, en orden: salen primero y la primera viene elegida. */
export const deSiempreLibres = (horas: readonly HoraParaAbrir[]) => horas.filter((h) => h.deSiempre && h.libre);

/** Lo que abre «Otra hora»: todas las demás, en orden, con las tachadas (una de siempre ya ocupada sale aquí, tachada). */
export const otrasHoras = (horas: readonly HoraParaAbrir[]) => horas.filter((h) => !(h.deSiempre && h.libre));

/**
 * Las horas con las que el servidor rechazó después de leer el cuadro: `tomadas`, otra persona agregó una a esa hora («ya
 * hay clase»); `pasadas`, ya pasó o ya cerró su reserva («ya pasó»). Cuál es cuál lo dice `tachaComo`.
 */
export const conTachadas = (horas: readonly HoraParaAbrir[], tomadas: ReadonlySet<string>, pasadas: ReadonlySet<string> = new Set()): HoraParaAbrir[] =>
  horas.map((h) => (pasadas.has(h.time) ? { ...h, libre: false, porque: 'paso' } : tomadas.has(h.time) ? { ...h, libre: false, porque: 'hay_clase' } : h));

/**
 * La hora con que abre la tira (bloque 8, punto 9): la del hueco de la semana si está libre; si no, la primera de siempre
 * libre; si no, ninguna («Elige la hora»).
 */
export function horaInicial(horas: readonly HoraParaAbrir[], pedida?: string): string | null {
  if (pedida && horas.some((h) => h.time === pedida && h.libre)) return pedida;
  return deSiempreLibres(horas)[0]?.time ?? null;
}

/** «Otra hora» viene abierta si no queda ninguna de siempre libre o si la hora elegida no es de siempre. */
export function otraAbierta(horas: readonly HoraParaAbrir[], hora: string | null): boolean {
  const sie = deSiempreLibres(horas);
  return sie.length === 0 || (hora !== null && !sie.some((h) => h.time === hora));
}

/**
 * Quién viene elegida: la del turno de esa hora (se parte a las 14:00); si nadie lo da, la del otro; si no, la primera. Sin
 * hora, la de la tarde (`elec6`, p6-linea.js:92).
 */
export function coachDelTurno(c: Pick<CuadroAbrir, 'manana' | 'tarde' | 'coaches'>, hora: string | null): string | null {
  const manana = hora !== null && turnoDe(hora) === 'manana';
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

/**
 * El renglón de las tachadas, con «Otra hora» abierta (spec 3, tabla). Si no queda hora de siempre libre, dice eso en su
 * lugar. `null` si no hay ninguna tachada.
 */
export function pieTachadas(horas: readonly HoraParaAbrir[], esHoy: boolean): string | null {
  if (horas.every((h) => h.libre)) return null;
  const agotadas = horas.some((h) => h.deSiempre) && deSiempreLibres(horas).length === 0;
  if (agotadas) return esHoy ? SIN_HORAS.hoy : SIN_HORAS.otroDia;
  return esHoy ? 'Las tachadas ya pasaron o ya tienen clase.' : 'Las tachadas ya tienen clase.';
}

/** Lo que oye el lector en una hora: la hora y, si está tachada, por qué. */
export const etiquetaHora = (h: Pick<HoraParaAbrir, 'time' | 'libre' | 'deSiempre'>, esHoy: boolean) =>
  h.libre ? timeLabel(h.time) : `${timeLabel(h.time)}, ${esHoy ? 'ya pasó o ya hay clase' : 'ya hay clase'}`;

/**
 * Si el servidor dice que la hora ya no se puede (otra clase a esa hora: campo `time`; ya no se reserva o ya pasó), la
 * pantalla la tacha y la suelta.
 */
export const tachaLaHora = (r: { message: string; field?: string }) => tachaComo(r) !== null;

/** Con qué motivo la tacha la tira: otra clase (campo `time`), «ya hay clase»; ya pasó o ya no se reserva, «ya pasó». */
export function tachaComo(r: { message: string; field?: string }): Extract<PorQueNo, 'hay_clase' | 'paso'> | null {
  if (r.field === 'time') return 'hay_clase';
  return /^A esa hora ya no se puede reservar|^Esa hora ya pasó\./.test(r.message) ? 'paso' : null;
}

/** «Listo. Ya hay clase el viernes 11 a las 8:00 PM con Cami.» («hoy» si es hoy). */
export const textoListoAgregar = (p: { dia: string; hoy: string; time: string; coach: string }) =>
  `Listo. Ya hay clase ${p.dia === p.hoy ? 'hoy' : `el ${elDia(p.dia)}`} a ${laHora(p.time)} con ${p.coach}.`;

type Fallo = { message: string; field?: string } | null;

/**
 * El error de la hoja: el del servidor si dice qué pasó; si no, el de la hoja. `null`: no llegó respuesta (sin red).
 * `perdida`: la hora, si un intento anterior a esa misma hora se quedó sin respuesta.
 */
export function errorAlAgregar(r: Fallo, perdida?: string): string {
  if (!r) return sinInternet(NO_SE_AGREGO);
  return perdida !== undefined && r.field === 'time' ? puedeSerLaTuya(perdida) : textoDeFallo(r, NO_SE_PUDO_AGREGAR);
}

/** El aviso si cerraron la hoja mientras guardaba: dice que la clase no se agregó, salvo si puede ser que sí. */
export function noSeAgrego(r: Fallo, perdida?: string): string {
  const t = errorAlAgregar(r, perdida);
  return t.startsWith(NO_SE_AGREGO) || (perdida !== undefined && t === puedeSerLaTuya(perdida)) ? t : `${NO_SE_AGREGO}. ${t}`;
}

/**
 * Cuántas coaches por renglón: hasta `max` y, si no caben en uno, renglones parejos (seis: tres y tres), para que ninguna
 * quede sola abajo.
 */
export const porRenglon = (n: number, max: number) => (n <= max ? Math.max(n, 1) : Math.ceil(n / Math.ceil(n / max)));
