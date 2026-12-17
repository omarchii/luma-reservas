import { addDays, laHora } from '@/lib/booking/time';
import { TURNOS, turnoDe, type Turno } from '@/lib/booking/turno';
import type { CuadroAbrir, HoraParaAbrir } from '@/lib/equipo/cuadro-abrir';
import { nombreDelDia } from '@/lib/fechas-es';
import { joinEs } from '@/lib/text';
import { elDia } from './dia';
import type { PorQueNo } from './horas';
import { seAgregaEnElTurno } from './semana';
import { sinInternet, textoDeFallo } from './textos';
import type { VentanaDeDias } from './ventana';

/*
 * «Agregar una clase» (spec 6.2, D-50, D-55 y D-65; bloque 8, `agregar8`): a cualquier hora en punto de 6:00 AM a 9:00 PM,
 * en la tira de horas (`horas.ts`). El horario de siempre es una ayuda: la tira abre en su primera hora libre. Las tachadas
 * las dice el servidor (`cuadroAbrirAction`); la pantalla solo suma las que el servidor rechazó mientras tanto.
 */
export const SOLO_ESTA_VEZ = 'Es solo esta vez; el horario fijo va en Ajustes.';
const NO_SE_AGREGO = 'No se pudo agregar la clase';
export const NO_SE_PUDO_AGREGAR = `${NO_SE_AGREGO}. Vuelve a intentar.`;

/** Se fue el internet después de mandarla y el reintento choca en esa misma hora: pudo haberse guardado la primera vez. */
export const puedeSerLaTuya = (time: string) => `Ya hay clase a ${laHora(time)}: puede ser la que acabas de agregar. Revisa el día.`;
/** Las horas de siempre que siguen libres, en orden: la primera viene elegida. */
export const deSiempreLibres = (horas: readonly HoraParaAbrir[]) => horas.filter((h) => h.deSiempre && h.libre);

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
export function horaInicial(horas: readonly HoraParaAbrir[], pedida?: string, turno?: Turno): string | null {
  if (pedida && horas.some((h) => h.time === pedida && h.libre)) return pedida;
  // Desde la caja «Agregar una clase · en la tarde» de la semana, no abre con una hora de la mañana.
  return deSiempreLibres(horas).find((h) => !turno || turnoDe(h.time) === turno)?.time ?? null;
}

/**
 * Quién viene elegida: la del turno de esa hora (se parte a las 14:00); si nadie lo da, la del otro. Sin hora, la de la tarde
 * (`elec6`, p6-linea.js:92). Si ese día no queda ninguna clase en pie, la misma regla con el horario de siempre de esa fecha
 * (`delHorario`), como el dibujo (`c1coDe`, c1-a.js:281); si tampoco ahí hay nadie (el domingo para un evento), ninguna: la
 * hoja abre sin coach (decisiones del usuario del 2026-12-16).
 */
export function coachDelTurno(c: Pick<CuadroAbrir, 'manana' | 'tarde' | 'delHorario'>, hora: string | null): string | null {
  const manana = hora !== null && turnoDe(hora) === 'manana';
  const delTurno = (t: { manana: string | null; tarde: string | null }) => (manana ? (t.manana ?? t.tarde) : (t.tarde ?? t.manana));
  return delTurno(c) ?? (c.delHorario ? delTurno(c.delHorario) : null);
}

/** Lo que pide el botón apagado (`c1agr`, c1-a.js:268): primero la hora, luego quién la da; `null`, ya se puede agregar. */
export const loQueFalta = (hora: string | null, coachId: string | null) => (!hora ? 'Elige la hora' : !coachId ? 'Elige quién la da' : null);

export type QueDa = 'manana' | 'tarde' | 'todo' | null;
/** Qué da esa coach ese día (el sol y la luna en celular). */
export function queDa(c: Pick<CuadroAbrir, 'manana' | 'tarde'>, coachId: string): QueDa {
  const m = c.manana === coachId;
  const t = c.tarde === coachId;
  return m && t ? 'todo' : m ? 'manana' : t ? 'tarde' : null;
}
const TEXTO_DA = { manana: 'Da la mañana', tarde: 'Da la tarde', todo: 'Da todo el día', libre: 'Libre hoy' } as const;
/**
 * «Da la mañana», «Da la tarde», «Da todo el día» o «Libre hoy» (computadora y lector de pantalla), en Agregar y en «¿Quién da
 * la clase?». «Libre hoy» siempre, también si la clase es otro día (decisión del usuario del 2026-12-11; coach8).
 */
export const textoDa = (d: QueDa) => TEXTO_DA[d ?? 'libre'];

/** Con qué motivo la tacha la tira: otra clase (campo `time`), «ya hay clase»; ya pasó o ya no se reserva, «ya pasó». */
export function tachaComo(r: { message: string; field?: string }): Extract<PorQueNo, 'hay_clase' | 'paso'> | null {
  if (r.field === 'time') return 'hay_clase';
  return /^A esa hora ya no se puede reservar|^Esa hora ya pasó\./.test(r.message) ? 'paso' : null;
}

/** «Listo. Ya hay clase el viernes 11 a las 8:00 PM con Cami.» («hoy» si es hoy). */
export const textoListoAgregar = (p: { dia: string; hoy: string; time: string; coach: string }) =>
  `Listo. Ya hay clase ${p.dia === p.hoy ? 'hoy' : `el ${elDia(p.dia)}`} a ${laHora(p.time)} con ${p.coach}.`;

type Fallo = { message: string; field?: string } | null;

/** `YA_HAY_OTRA` de `class-move.ts` (de servidor: aquí se repite, como en `mover.ts`). */
const YA_HAY_OTRA = 'A esa hora ya hay otra clase.';

/**
 * Los intentos de la hoja que se quedaron sin respuesta van en `perdidas` con su elección y su hora (`una|18:00`): pudieron
 * haberse guardado. Devuelve `perdida`, la hora, si uno anterior a esa misma hora se perdió con cualquier elección (los dos
 * pudieron crear la clase de ese día), y `conTodos`, si uno de esos fue con «Todos» (solo ese toca el horario de siempre). Si
 * este tampoco tuvo respuesta, lo anota.
 */
export function anotarPerdida(perdidas: Set<string>, cada: Cada, time: string, r: Fallo): { perdida?: string; conTodos: boolean } {
  const conUna = perdidas.has(`una|${time}`);
  const conTodos = perdidas.has(`todas|${time}`);
  if (!r) perdidas.add(`${cada}|${time}`);
  return { perdida: conUna || conTodos ? time : undefined, conTodos };
}

/**
 * El error de la hoja: el del servidor si dice qué pasó; si no, el de la hoja. `null`: no llegó respuesta (sin red).
 * `perdida`: la hora, si un intento anterior a esa misma hora se quedó sin respuesta (`anotarPerdida`): entonces, que choque
 * en la hora puede ser la suya. `conTodos`: uno de esos fue con «Todos»; entonces también que ya haya otra clase en el horario
 * de siempre (`YA_HAY_OTRA`, sin campo) puede ser la hora que guardó (decisión del usuario del 2026-12-16).
 */
export function errorAlAgregar(r: Fallo, perdida?: string, conTodos = false): string {
  if (!r) return sinInternet(NO_SE_AGREGO);
  const pudoSerLaSuya = r.field === 'time' || (conTodos && r.field === undefined && r.message === YA_HAY_OTRA);
  return perdida !== undefined && pudoSerLaSuya ? puedeSerLaTuya(perdida) : textoDeFallo(r, NO_SE_PUDO_AGREGAR);
}

/** El aviso si cerraron la hoja mientras guardaba: dice que la clase no se agregó, salvo si puede ser que sí. */
export function noSeAgrego(r: Fallo, perdida?: string, conTodos = false): string {
  const t = errorAlAgregar(r, perdida, conTodos);
  return t.startsWith(NO_SE_AGREGO) || (perdida !== undefined && t === puedeSerLaTuya(perdida)) ? t : `${NO_SE_AGREGO}. ${t}`;
}

/**
 * Cuántas coaches por renglón: hasta `max` y, si no caben en uno, renglones parejos (seis: tres y tres), para que ninguna
 * quede sola abajo.
 */
export const porRenglon = (n: number, max: number) => (n <= max ? Math.max(n, 1) : Math.ceil(n / Math.ceil(n / max)));

/** El día que se repite: «Todos los lunes», «Todos los domingos» (`c1agr`, c1-a.js:261). */
export function todosLos(fecha: string): string {
  const d = nombreDelDia(fecha);
  return `Todos los ${d.endsWith('s') ? d : `${d}s`}`;
}

/** «Solo esta semana» (una clase extra) o «Todos los lunes» (entra al horario de siempre, crítica 1, F2). */
export type Cada = 'una' | 'todas';
/** La pista «Cada cuándo» de la hoja (`c1a-cada`, c1-a.js:270): solo con `horario.editar` (spec §12). */
export const opcionesCada = (fecha: string): { value: Cada; label: string }[] => [
  { value: 'una', label: 'Solo esta semana' },
  { value: 'todas', label: todosLos(fecha) },
];

/** «Listo. Hay clase todos los lunes a las 11:00 AM con Cami.» (`c1agrListo`, c1-a.js:280). */
export const textoListoTodos = (p: { dia: string; time: string; coach: string }) => `Listo. Hay clase ${todosLos(p.dia).toLowerCase()} a ${laHora(p.time)} con ${p.coach}.`;

/**
 * Las fechas ya armadas que se quedan como están porque ya tienen clase a esa hora (spec §5): «El lunes 28 ya hay clase a esa
 * hora: se queda como está.»; con dos o más, «El lunes 28 y el lunes 4 ya tienen clase a esa hora: se quedan como están.»
 */
export function textoChoques(fechas: readonly string[]): string | null {
  if (fechas.length === 0) return null;
  if (fechas.length === 1) return `El ${elDia(fechas[0])} ya hay clase a esa hora: se queda como está.`;
  return `El ${joinEs(fechas.map((f, i) => (i === 0 ? elDia(f) : `el ${elDia(f)}`)))} ya tienen clase a esa hora: se quedan como están.`;
}

/** Un día con alguna hora que aún se puede agregar (ya armado y con horas por venir): el renglón «Agregar» de su pie (F2·1). */
export const seAgregaElDia = (fecha: string, ahora: Date, v: Pick<VentanaDeDias, 'armadoHasta'>) => TURNOS.some((t) => seAgregaEnElTurno(fecha, t, ahora, v));

/** El domingo de esa semana, si no sale en ella y aún se le puede agregar algo: la liga «Agregar el domingo 13» (F2·1). */
export function domingoPorAgregar(lunes: string, dias: number, ahora: Date, v: Pick<VentanaDeDias, 'armadoHasta'>): string | null {
  if (dias >= 7) return null;
  const domingo = addDays(lunes, 6);
  return seAgregaElDia(domingo, ahora, v) ? domingo : null;
}
