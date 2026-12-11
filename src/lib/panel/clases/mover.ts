import type { ActionResult } from '@/lib/action-result';
import { HORAS_PARA_ABRIR, chocaEnElDia } from '@/lib/booking/huecos';
import { laHora, studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { SOLO_ESTA_VEZ, porRenglon } from './agregar';
import { horasDeTira, type HoraDeTira } from './horas';
import { cuandoEsElDia, sinDetalle, sinInternet, textoDeFallo, yLesAvisamos } from './textos';

/*
 * Mover una clase o cambiar de coach (spec 6.2; bloque 1, `moverP`). Lo que decide de verdad es el servidor
 * (`src/lib/booking/class-move.ts`): aquí, qué se ofrece y qué se dice. A quién se avisa, como él: al mover, a quienes
 * tienen lugar y a la lista de espera; al cambiar de coach, solo a quienes tienen lugar y solo si no ha empezado.
 */

/*
 * Bloque 8 (D-65): la hoja nueva usa la tira (`tiraParaMover`) y un solo renglón (`apoyo.ts`). `TACHADAS_MOVER`,
 * `horasParaMover` (la rejilla), `avisoMover`, `avisoCoach` y `soloEstaVez` solo siguen por la hoja de hoy: los quita la
 * tanda de pantallas.
 */
export const TACHADAS_MOVER = 'Tachadas, las horas que ya tienen clase.';

/*
 * Textos que no están en el dibujo ni en la spec y aún no aprueba el usuario (2026-12-11): solo se escriben aquí.
 */
export const SIN_HORAS = 'Ya no quedan horas libres este día.';
export const SIN_OTRA_COACH = 'No hay otra coach libre a esa hora.';
/** Al guardar, la clase ya estaba a esa hora: otra persona la movió mientras tanto. */
const yaEstaA = (time: string) => `La clase ya está a ${laHora(time)}.`;
/** Al guardar, ya era su coach: otra persona la cambió mientras tanto. */
const yaLaDa = (coach: string) => `${coach} ya da esta clase.`;

type ParaMover = Pick<ClaseEquipo, 'id' | 'localDate' | 'time' | 'startsAt' | 'durationMinutes' | 'status'>;
export type HoraParaMover = { time: string; libre: boolean };

/**
 * Las demás horas en punto del día que vienen (6:00 AM a 9:00 PM; las que ya pasaron no salen, como `moverP`,
 * p1-linea.js:333). Tachadas, las que se encimarían con otra clase en pie (un solo salón). Son más de cinco: rejilla, no pista
 * (spec 3). `tomadas` y `pasadas`: las que el servidor rechazó después de leer el día.
 */
export function horasParaMover(c: ParaMover, delDia: readonly ParaMover[], ahora: Date, { tomadas, pasadas }: { tomadas: ReadonlySet<string>; pasadas: ReadonlySet<string> }): HoraParaMover[] {
  const otras = delDia.filter((o) => o.id !== c.id && o.status === 'programada');
  return HORAS_PARA_ABRIR.filter((t) => t !== c.time && !pasadas.has(t) && studioInstant(c.localDate, t).getTime() > ahora.getTime()).map((time) => ({
    time,
    libre: !tomadas.has(time) && !chocaEnElDia(otras, c.localDate, time, c.durationMinutes),
  }));
}
/**
 * La tira de «Mover la clase» (bloque 8, punto 10): las 16 horas del mismo día. Tachadas la que tiene hoy, las que ya
 * pasaron o ya cerraron su reserva (como «Agregar una clase»; el servidor también las rechaza) y las que se encimarían con
 * otra clase en pie. `cierraMinutos` viene de `paraMover`; `tomadas` y `pasadas`, las que el servidor rechazó después de
 * leer el día (`tachaParaMover` y `pasaLaHora`).
 */
export function tiraParaMover(
  c: ParaMover,
  delDia: readonly ParaMover[],
  ahora: Date,
  cierraMinutos: number,
  { tomadas, pasadas }: { tomadas: ReadonlySet<string>; pasadas: ReadonlySet<string> },
): HoraDeTira[] {
  const enPie = delDia.filter((o) => o.id !== c.id && o.status === 'programada');
  return horasDeTira({ fecha: c.localDate, duracion: c.durationMinutes, enPie, ahora, cierraMinutos, laDeHoy: c.time, tomadas, pasadas });
}

/** Si esa hora se puede elegir todavía: la elegida se suelta sola cuando pasa o cuando alguien la toma. */
export const quedaLibre = (horas: readonly Pick<HoraParaMover, 'time' | 'libre'>[], time: string | null) => horas.some((h) => h.time === time && h.libre);

/** La clase no viene en el día recién leído: ya no la ve (`NO_ENCONTRADA`, `src/lib/equipo/acceso.ts`). */
export const NO_ESTA = 'No encontramos esa clase.';
/** Por qué ya no se puede mover, con las palabras del servidor; `null`: sí se puede. `c` es la que trae el día recién leído. */
export function seSigueMoviendo(c: Pick<ClaseEquipo, 'status' | 'startsAt'> | undefined, ahora: Date): string | null {
  if (!c) return NO_ESTA;
  if (c.status !== 'programada') return 'Esta clase ya estaba cancelada.';
  return c.startsAt.getTime() <= ahora.getTime() ? 'Esta clase ya empezó.' : null;
}

/** Otra persona la cambió después de pintarse la pantalla: otra hora, otra coach, cancelada o ya no la ve (`ahora` sin valor). */
export const cambioMientras = (pintada: { time: string; coach: { id: string }; status: string }, ahora: { time: string; coachId: string; status: string } | undefined) =>
  !ahora || ahora.time !== pintada.time || ahora.coachId !== pintada.coach.id || ahora.status !== pintada.status;

const alumnas = (n: number) => `${n} ${n === 1 ? 'alumna' : 'alumnas'}`;
/** Bajo el título de mover, solo en computadora: «con Andrea · 4 alumnas». */
export const subMover = (coach: string, n: number) => (n > 0 ? `con ${coach} · ${alumnas(n)}` : `con ${coach}`);
/** Qué pasa con las que tienen lugar (`moveClass` las deja y pueden cancelar sin costo). */
export const avisoMover = (n: number) => (n === 0 ? null : n === 1 ? 'Conserva su lugar o cancela sin costo.' : 'Conservan su lugar o cancelan sin costo.');
/**
 * A cuántas les va a avisar, si hay fila de espera: la misma suma que dice «Listo» al terminar. Sin fila, nada: el número de
 * alumnas ya está arriba. Las cuenta el servidor (`paraMover`), con las mismas condiciones con que avisa.
 */
export function avisoConFila({ alumnas, enEspera }: { alumnas: number; enEspera: number }): string | null {
  if (enEspera === 0) return null;
  const fila = enEspera === 1 ? 'la que está en espera' : `las ${enEspera} en espera`;
  if (alumnas === 0) return `${enEspera === 1 ? 'Le' : 'Les'} avisamos a ${fila}.`;
  return `Les avisamos a ${alumnas === 1 ? 'su alumna' : `las ${alumnas} alumnas`} y a ${fila}.`;
}
/** `avisadas`: lo que contó el servidor (también la lista de espera). */
export const textoListoMover = (time: string, avisadas: number) => `Listo. La clase pasó a ${laHora(time)}${yLesAvisamos(avisadas)}.`;
/** Lo que oye el lector en el cuadro de una hora a otra. */
export const etiquetaCambio = (de: string, a: string | null) => (a ? `De ${laHora(de)} a ${laHora(a)}` : `Ahora es a ${laHora(de)}`);

type QuienYCuando = { dia: string; hoy: string; time: string; coach: string };
/** Bajo el título de «¿Quién da la clase?», solo en computadora. */
export const subCoach = (p: QuienYCuando) => `${cuandoEsElDia(p.dia, p.hoy)} a ${laHora(p.time)} · la da ${p.coach}`;
/** Evita creer que cambió el horario de siempre. `deSiempre`: quien la da la semana que sigue; `null`, una clase extra. */
export const soloEstaVez = (p: { dia: string; hoy: string; deSiempre: string | null }) =>
  p.deSiempre === null ? SOLO_ESTA_VEZ : `${p.dia === p.hoy ? 'Solo por hoy' : 'Solo esta clase'}; después sigue ${p.deSiempre}.`;
/** El aviso a las alumnas; ya empezada no se les avisa (están en el salón con la suplente). */
export function avisoCoach(n: number, empezo: boolean): string | null {
  if (empezo || n === 0) return null;
  return n === 1 ? 'Le avisamos a su alumna; su lugar no cambia.' : `Les avisamos a las ${n} alumnas; su lugar no cambia.`;
}
export const textoListoCoach = (p: QuienYCuando & { avisadas: number }) =>
  `Listo. ${cuandoEsElDia(p.dia, p.hoy)} a ${laHora(p.time)} da la clase ${p.coach}.${p.avisadas === 0 ? '' : p.avisadas === 1 ? ' Ya le avisamos a su alumna.' : ' Ya les avisamos.'}`;

/** Cuántas coaches por renglón: en celular, hasta cuatro (b1-coa); en computadora, hasta cinco. Sin dejar una sola abajo (`porRenglon`). */
export const coachesPorRenglon = (n: number): { celular: number; computadora: number } => ({ celular: porRenglon(n, 4), computadora: porRenglon(n, 5) });

type Respuesta = ActionResult<{ notified: number }> | null;
const dijo = (r: Respuesta, message: string) => r !== null && !r.ok && r.message === message;
/** Otra clase a esa hora: se tacha. */
export const tachaParaMover = (r: Respuesta) => dijo(r, 'A esa hora ya hay otra clase.');
/** Pasó, o cerró su reserva, mientras se elegía (el texto de `yaNoSeReserva`): se suelta. */
export const pasaLaHora = (r: Respuesta) => dijo(r, 'Esa hora ya pasó.') || (r !== null && !r.ok && r.message.startsWith('A esa hora ya no se puede reservar'));
/** Esa coach ya no puede darla (da otra a esa hora o salió del equipo): sale de la lista. */
export const loQuitaDeLaLista = (r: Respuesta) => r !== null && !r.ok && (r.message.endsWith(' ya da otra clase a esa hora.') || dijo(r, 'No encontramos a esa coach.'));

/**
 * Qué se dice al terminar: `listo`, o el `error` de la hoja y el `aviso` si ya la cerraron (dice de qué clase habla).
 * `perdida`: un intento de antes con lo mismo se quedó sin respuesta. Si al repetir el servidor dice que ya estaba así, ese
 * intento sí se guardó: es «Listo», sin decir a cuántas avisó, porque no se sabe.
 */
export type AlTerminar = { listo: string } | { error: string; aviso: string };

function fallo(r: Exclude<Respuesta, { ok: true }>, enLaHoja: string, conLaClase: string): AlTerminar {
  if (!r) return { error: sinInternet(enLaHoja), aviso: sinInternet(conLaClase) };
  const generico = sinDetalle(r.message);
  return { error: textoDeFallo(r, `${enLaHoja}. Vuelve a intentar.`), aviso: `${conLaClase}. ${generico ? 'Vuelve a intentar.' : r.message}` };
}

export function alMover(r: Respuesta, p: { de: string; a: string; perdida: boolean }): AlTerminar {
  if (r?.ok) return { listo: textoListoMover(p.a, r.data.notified) };
  if (dijo(r, 'Elige una hora distinta.')) return p.perdida ? { listo: textoListoMover(p.a, 0) } : { error: yaEstaA(p.a), aviso: yaEstaA(p.a) };
  return fallo(r, 'No se pudo mover', `No se pudo mover la clase de ${laHora(p.de)}`);
}

export function alCambiarCoach(r: Respuesta, p: QuienYCuando & { perdida: boolean }): AlTerminar {
  if (r?.ok) return { listo: textoListoCoach({ ...p, avisadas: r.data.notified }) };
  if (dijo(r, 'Ya es su coach.')) return p.perdida ? { listo: textoListoCoach({ ...p, avisadas: 0 }) } : { error: yaLaDa(p.coach), aviso: yaLaDa(p.coach) };
  return fallo(r, 'No se pudo guardar', `No se pudo cambiar de coach la clase de ${laHora(p.time)}`);
}
