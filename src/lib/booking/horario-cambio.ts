import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { booking, classSession, paymentHold, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { readState } from '@/lib/system-state';
import { cancelClassInTx, type CancelOrigen } from './class-cancel';
import { candadoDelDia, changeCoachInTx, moveClassInTx } from './class-move';
import { lockStudentRow, type ClassRow, type StudioActor } from './core';
import { diasAbiertos, veLaAlumna } from './dias-abiertos';
import { horasPara, type SlotVigente } from './horario-version';
import { getBookingRules, type BookingRules } from './rules';
import { addDays, dayLabelShort, laHora, studioDate, studioInstant, studioTime, weekdayOf } from './time';
import { TURNOS, turnoDe, type Turno } from './turno';

/*
 * Lo que un horario nuevo le hace a las clases ya creadas (decisión 4 del plan de la 2b, con la regla del usuario del
 * 2026-12-08: empieza en una fecha que las alumnas aún no ven y solo toca fechas que aún no ven; una clase con alumnas no
 * se toca). Aquí, lo que comparten la lectura (`leerHorario`: las fechas que ofrece), la vista previa (`vistaPreviaHorario`,
 * no escribe) y el guardado (`aplicarTurno`, tarea 12): qué días ven, qué fechas toca, qué clases cuentan, cómo se
 * emparejan y si el día quedaría encimado.
 */

const MIN = 60_000;

/** Los estados de una reserva y de una lista de espera (los `check` de `src/db/schema/booking.ts`). */
type EstadoReserva = 'reservada' | 'cancelada' | 'cancelada_tarde' | 'tomada' | 'falta';
type EstadoEspera = 'esperando' | 'ofrecida' | 'aceptada' | 'vencida' | 'retirada';
/** Reservas con las que una alumna ya cuenta con la clase: en pie, tomada, perdida o cancelada tarde (cancelar la clase se la regresaría). */
const CON_ALGO: EstadoReserva[] = ['reservada', 'tomada', 'falta', 'cancelada_tarde'];
/** Alguien en la lista de espera de la clase. */
const EN_ESPERA: EstadoEspera[] = ['esperando', 'ofrecida'];
/** Las clases que se cancelan al cerrar el día, su mañana o su tarde, y que «Volver a abrir» pone otra vez en pie. */
const CIERRES: readonly CancelOrigen[] = ['dia', 'manana', 'tarde'];

/**
 * Lo que hace falta para saber qué días ven las alumnas (`veLaAlumna`): hoy, `abreDias` y los días abiertos antes. Se
 * calcula igual al leer, en la vista previa y al guardar (ahí, ya con `candadoDeDias`: «Abrir ya» no se cuela).
 */
export type LoQueVen = { today: string; rules: Pick<BookingRules, 'abreDias'>; abiertos: ReadonlySet<string> };

export async function loQueVen(db: DbOrTx, now: Date): Promise<LoQueVen> {
  const today = studioDate(now);
  return { today, rules: await getBookingRules(db), abiertos: await diasAbiertos(db, today) };
}

/** Las `n` primeras fechas de ese día de la semana (desde mañana) que las alumnas aún no ven: las que ofrece «desde el…». */
export function fechasSinVer(weekday: number, ven: LoQueVen, n = 3): string[] {
  const out: string[] = [];
  // Termina: los días abiertos antes son pocos y `abreDias` llega a 60.
  for (let f = addDays(ven.today, (weekday - weekdayOf(ven.today) + 7) % 7 || 7); out.length < n; f = addDays(f, 7)) {
    if (!veLaAlumna(f, ven.today, ven.rules, ven.abiertos)) out.push(f);
  }
  return out;
}

/**
 * El horario nuevo empieza en una fecha que las alumnas aún no ven (regla del usuario del 2026-12-08: lo que ya ven va a
 * pasar). Si ya la ven, el error dice la primera fecha de ese día de la semana que aún no ven.
 */
export function revisarDesde(desde: string, ven: LoQueVen): void {
  if (!veLaAlumna(desde, ven.today, ven.rules, ven.abiertos)) return;
  const primera = fechasSinVer(weekdayOf(desde), ven, 1)[0];
  throw new UserFacingError(`Las alumnas ya ven ese día; el horario nuevo puede empezar desde el ${dayLabelShort(primera).toLowerCase()}.`, 'desde');
}

/**
 * Una clase ya creada del turno, con lo que importa para emparejarla. `ajustada`: Gerencia la movió o le cambió la coach.
 * `conAlumnas`: alguna reserva que cuenta (`CON_ALGO`) o alguien en su lista de espera.
 */
export type ClaseDelTurno = {
  id: string;
  time: string;
  coachId: string;
  durationMinutes: number;
  status: 'programada' | 'cancelada';
  extra: boolean;
  ajustada: boolean;
  conAlumnas: boolean;
  cancelOrigen: CancelOrigen | null;
};

/** Una hora del horario nuevo. `slotId`: su renglón (null en la vista previa, que no guarda nada). */
export type HoraNueva = { slotId: string | null; time: string; coachId: string; durationMinutes: number };

/**
 * Qué pasa con cada clase y con cada hora nueva:
 * - `mano`: hecha a mano (extra, ajustada o cancelada que no fue por horario); no se toca. `ocupa`: la hora nueva que se
 *   queda con ella (esa hora no crea otra clase).
 * - `conAlumnas`: del horario, en pie y con alumnas (regla del usuario del 2026-12-08: alguien ya cuenta con ella); no se
 *   toca y no es como el horario nuevo. `ocupa`: la hora nueva de su misma hora, si hay (esa hora no crea otra clase).
 *   Si su hora nueva es igual (hora, coach y duración), es `queda`.
 * - `queda`: emparejada con una hora igual (misma hora, coach y duración).
 * - `cambia`: sin alumnas y emparejada con otra hora (`mover`, se mueve), otra coach (`coach`) u otra duración
 *   (`duracion`, no cuenta en `ResumenCambio`).
 * - `cancelar`: del horario, sin alumnas y sin pareja; se cancela como «Cancelar una clase» (`cancel_origen = 'horario'`).
 * - `crear`: hora nueva sin pareja; crea su clase.
 * - `cerrada`: del horario (ni extra ni ajustada) y cancelada con «Cerrar este día» (`dia`, `manana` o `tarde`) en un turno
 *   que no quedó cerrado entero (revisión de calidad de la tarea 12, I1 (b)). Sigue cancelada y sin avisos; lo que cambia
 *   es qué trae «Volver a abrir»: la clase del horario nuevo a esa hora, no la vieja. Con una hora nueva igual a su misma
 *   hora (hora, coach y duración, `queda`), se queda con el cierre y toma el renglón nuevo. Con una hora nueva distinta a su
 *   misma hora (`reemplaza`), pasa a cancelada por el horario y la hora nueva se crea cancelada con el mismo cierre. Sin
 *   hora nueva a su hora (las dos nulas), pasa a cancelada por el horario. No cuenta en `ResumenCambio`.
 */
export type CambioDeClase =
  | { tipo: 'mano'; classId: string; ocupa: HoraNueva | null }
  | { tipo: 'conAlumnas'; classId: string; ocupa: HoraNueva | null }
  | { tipo: 'queda'; classId: string; nueva: HoraNueva }
  | { tipo: 'cambia'; classId: string; nueva: HoraNueva; mover: boolean; coach: boolean; duracion: boolean }
  | { tipo: 'cancelar'; classId: string }
  | { tipo: 'crear'; nueva: HoraNueva }
  | { tipo: 'cerrada'; classId: string; queda: HoraNueva | null; reemplaza: HoraNueva | null };

/** Cuántas clases se mueven, cambian de coach, se cancelan y se crean. Una que se mueve con otra coach cuenta en las dos. */
export type ResumenCambio = { mover: number; coach: number; cancelar: number; crear: number };

/**
 * Compara las clases ya creadas de un turno en una fecha con las horas nuevas (decisión 4):
 * 1. Las canceladas por un horario anterior no cuentan.
 * 2. Misma hora con misma hora (si a esa hora hay una en pie y una cancelada a mano, la en pie primero; la otra no se toca).
 * 3. Lo que sobra en pie (las del horario sin alumnas y las ajustadas, juntas, por hora e id) se empareja en orden con las
 *    horas nuevas sin pareja (la primera con la primera): así se conserva el orden y nada se cruza. La del horario se
 *    mueve; la ajustada se queda en su hora y no se toca, pero ocupa esa hora nueva (ya no crea otra clase). Una extra, una
 *    cancelada a mano o una del horario con alumnas no entra aquí: solo se empareja con su misma hora (paso 2) y, si no, se
 *    queda como está sin apartar ninguna hora (revisión del plan, P2-I3, decidido por el usuario el 2026-12-07; la de
 *    alumnas, regla del usuario del 2026-12-08).
 * 4. Sin pareja: la del horario sin alumnas se cancela; las demás se quedan. Hora nueva sin pareja: se crea.
 * Una del horario cancelada por un cierre (`cerrada`) se trata como una cancelada a mano (solo su misma hora, paso 2),
 * pero sigue el horario nuevo: ver `CambioDeClase`.
 * Una ajustada se queda en su hora aunque ocupe otra, y una extra o una con alumnas no se mueve: una del horario que se
 * mueve, o una hora nueva, puede quedar encimada con alguna de ellas. Eso lo dice `revisarEncimes` antes de guardar (con su
 * mensaje), como cualquier otro encime.
 */
export function compararTurno(existentes: ClaseDelTurno[], nuevas: HoraNueva[]): CambioDeClase[] {
  const out: CambioDeClase[] = [];
  const cuentan = existentes.filter((c) => !(c.status === 'cancelada' && c.cancelOrigen === 'horario'));
  const aMano = (c: ClaseDelTurno) => c.extra || c.ajustada || c.status === 'cancelada';
  // Del horario, en pie y con alumnas: no se toca y solo ocupa su misma hora. Lo hecho a mano con alumnas sigue su regla.
  const fijaPorAlumnas = (c: ClaseDelTurno) => !aMano(c) && c.conAlumnas;
  // Del horario y cancelada por un cierre: «Volver a abrir» tiene que traer el horario nuevo a esa hora (I1 (b)).
  const porCierre = (c: ClaseDelTurno) => c.status === 'cancelada' && !c.extra && !c.ajustada && CIERRES.includes(c.cancelOrigen as CancelOrigen);
  const sinHora = (c: ClaseDelTurno): CambioDeClase =>
    porCierre(c) ? { tipo: 'cerrada', classId: c.id, queda: null, reemplaza: null } : { tipo: 'mano', classId: c.id, ocupa: null };
  const emparejar = (c: ClaseDelTurno, h: HoraNueva): CambioDeClase => {
    // Solo llega con su misma hora (paso 2).
    if (porCierre(c)) {
      const igual = c.coachId === h.coachId && c.durationMinutes === h.durationMinutes;
      return { tipo: 'cerrada', classId: c.id, queda: igual ? h : null, reemplaza: igual ? null : h };
    }
    if (aMano(c)) return { tipo: 'mano', classId: c.id, ocupa: h };
    const mover = c.time !== h.time;
    const coach = c.coachId !== h.coachId;
    const duracion = c.durationMinutes !== h.durationMinutes;
    if (!mover && !coach && !duracion) return { tipo: 'queda', classId: c.id, nueva: h };
    if (c.conAlumnas) return { tipo: 'conAlumnas', classId: c.id, ocupa: h };
    return { tipo: 'cambia', classId: c.id, nueva: h, mover, coach, duracion };
  };
  const usadas = new Set<string>();
  const sinPareja: HoraNueva[] = [];
  for (const h of [...nuevas].sort((a, b) => a.time.localeCompare(b.time))) {
    const ahi = cuentan
      .filter((c) => c.time === h.time && !usadas.has(c.id))
      .sort((a, b) => (a.status === b.status ? a.id.localeCompare(b.id) : a.status === 'programada' ? -1 : 1));
    if (ahi.length === 0) {
      sinPareja.push(h);
      continue;
    }
    out.push(emparejar(ahi[0], h));
    // A una misma hora solo puede haber una en pie (índice de la base): las demás son canceladas a mano y no se tocan (una
    // del horario cerrada con el día pasa a cancelada por el horario: esa hora ya la tiene otra).
    for (const c of ahi) usadas.add(c.id);
    for (const c of ahi.slice(1)) out.push(sinHora(c));
  }
  const quedan = cuentan.filter((c) => !usadas.has(c.id)).sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
  // Una extra, una cancelada a mano o una del horario con alumnas solo se empareja con su misma hora (paso 2): aquí se
  // queda como está y no aparta nada.
  const fijas = quedan.filter((c) => c.extra || c.status === 'cancelada' || fijaPorAlumnas(c));
  // Paso 3: las en pie que sobran (del horario sin alumnas y ajustadas, juntas y por hora), en orden con las horas sin
  // pareja. Juntas y no las ajustadas al final: así una del horario nunca pasa antes que una ajustada más temprana.
  const enPie = quedan.filter((c) => !c.extra && c.status === 'programada' && !fijaPorAlumnas(c));
  let i = 0;
  for (const c of enPie) {
    const h = sinPareja[i];
    if (h) {
      out.push(emparejar(c, h));
      i++;
    } else {
      out.push(aMano(c) ? { tipo: 'mano', classId: c.id, ocupa: null } : { tipo: 'cancelar', classId: c.id });
    }
  }
  for (const c of fijas) out.push(fijaPorAlumnas(c) ? { tipo: 'conAlumnas', classId: c.id, ocupa: null } : sinHora(c));
  for (const h of sinPareja.slice(i)) out.push({ tipo: 'crear', nueva: h });
  return out;
}

export function resumirCambios(cambios: CambioDeClase[]): ResumenCambio {
  const r: ResumenCambio = { mover: 0, coach: 0, cancelar: 0, crear: 0 };
  for (const c of cambios) {
    if (c.tipo === 'cambia') {
      if (c.mover) r.mover++;
      if (c.coach) r.coach++;
    } else if (c.tipo === 'cancelar') r.cancelar++;
    else if (c.tipo === 'crear') r.crear++;
  }
  return r;
}

export function sumarResumen(a: ResumenCambio, b: ResumenCambio): ResumenCambio {
  return { mover: a.mover + b.mover, coach: a.coach + b.coach, cancelar: a.cancelar + b.cancelar, crear: a.crear + b.crear };
}

/**
 * Las fechas ya creadas de ese día de la semana desde `desde`: de `desde` a lo que ya creó el reloj
 * (`reservas.clases_hasta`, decisión 6), cada 7 días, también las que las alumnas ya ven. Son las que el guardado bloquea
 * antes de borrar versiones (borrar vacía el renglón de sus clases; revisión de calidad de la tarea 12, I2). Sin
 * `clases_hasta`, ninguna.
 */
export async function fechasCreadasDesde(db: DbOrTx, desde: string): Promise<string[]> {
  const hasta = await readState<string>(db, 'reservas.clases_hasta');
  const out: string[] = [];
  if (hasta) for (let f = desde; f <= hasta; f = addDays(f, 7)) out.push(f);
  return out;
}

/**
 * Las fechas ya creadas que toca un cambio desde `desde` (una fecha de ese día de la semana que las alumnas aún no ven,
 * `revisarDesde`): las de `fechasCreadasDesde` **sin las que las alumnas ya ven** (un día posterior abierto antes no se
 * toca; regla del usuario del 2026-12-08). Lo de más allá solo se guarda: el reloj lo arma con la versión nueva.
 */
export async function fechasPorAplicar(db: DbOrTx, desde: string, ven: LoQueVen): Promise<string[]> {
  return (await fechasCreadasDesde(db, desde)).filter((f) => !veLaAlumna(f, ven.today, ven.rules, ven.abiertos));
}

/**
 * Las fechas ya creadas desde `desde` que el cambio se salta porque las alumnas ya las ven (las otras de
 * `fechasCreadasDesde`): como `desde` es una que aún no ven, todas se abrieron antes («Abrir ya», la semana o al bajar
 * «cuántos días ven»). Se quedan como están y se cambian clase por clase desde Clases; si su «Deshacer» las vuelve a
 * cerrar, se ponen al día ahí (`aplicarFechas`). Caso 1 de Fable de la 2b, decisión del usuario del 2026-12-08.
 */
export async function fechasQueSeQuedan(db: DbOrTx, desde: string, ven: LoQueVen): Promise<string[]> {
  return (await fechasCreadasDesde(db, desde)).filter((f) => veLaAlumna(f, ven.today, ven.rules, ven.abiertos));
}

/** El estado de una clase (el `check` de la base solo deja estos dos): uno nuevo no se cuela sin aviso. */
function estadoDe(c: ClassRow): ClaseDelTurno['status'] {
  if (c.status === 'programada' || c.status === 'cancelada') return c.status;
  throw new Error(`Estado de clase desconocido: ${c.status}`);
}

const delTurno = (c: ClassRow, conAlumnas: boolean): ClaseDelTurno => ({
  id: c.id,
  time: studioTime(c.startsAt),
  coachId: c.coachId,
  durationMinutes: c.durationMinutes,
  status: estadoDe(c),
  extra: c.extra,
  ajustada: c.ajustadaAt !== null,
  conAlumnas,
  cancelOrigen: c.cancelOrigen,
});

/**
 * El turno de una clase es el de su hora de origen: una que Gerencia movió de la mañana a la tarde sigue siendo de la
 * mañana (`moved_from` guarda la primera hora y se vacía si regresa a ella). Así, cambiar la tarde no se queda con ella ni
 * cambiar la mañana crea otra a su hora (revisión de la tarea 11, I1).
 */
export const turnoDeLaClase = (c: Pick<ClassRow, 'startsAt' | 'movedFrom'>): Turno => turnoDe(studioTime(c.movedFrom ?? c.startsAt));

/** De `ids`, las clases con alumnas: alguna reserva que cuenta (`CON_ALGO`), alguien en su lista de espera o un lugar apartado mientras paga. */
async function clasesConAlumnas(db: DbOrTx, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const reservas = await db.selectDistinct({ id: booking.classId }).from(booking).where(and(inArray(booking.classId, ids), inArray(booking.status, CON_ALGO)));
  const espera = await db
    .selectDistinct({ id: waitlistEntry.classId })
    .from(waitlistEntry)
    .where(and(inArray(waitlistEntry.classId, ids), inArray(waitlistEntry.status, EN_ESPERA)));
  // Un lugar apartado mientras paga cuenta como alumna: la clase no se quita como vacía (spec 3b §5).
  const pagando = await db
    .selectDistinct({ id: paymentHold.classId })
    .from(paymentHold)
    .where(and(inArray(paymentHold.classId, ids), eq(paymentHold.status, 'apartado')));
  return new Set([...reservas, ...espera, ...pagando].map((r) => r.id));
}

/**
 * Un turno cerrado con «Cerrar este día» en una fecha que las alumnas aún no ven (ninguna clase del horario en pie y alguna
 * cancelada por el cierre). El horario nuevo no pone clases en pie ese día: lo deja cerrado, ya con las horas nuevas, para
 * que «Volver a abrir» traiga el horario nuevo y no el viejo (revisión de la tarea 5). Las del horario viejo que son
 * iguales a una hora nueva (hora, coach y duración) se quedan con el renglón nuevo (`quedan`); las demás pasan a canceladas
 * por el horario (`viejas`: volver a abrir ya no las trae); cada hora nueva sin pareja se crea cerrada como el día
 * (`crear`, con el cierre de `cierre`). Lo hecho a mano (una extra, en pie o cerrada; una ajustada o cancelada a mano)
 * no se toca y ocupa su hora (esa hora no se crea).
 * Un turno sin ninguna clase del horario en pie ni cerrada, en un día cuyo otro turno se cerró con «Cerrar este día» todo
 * el día (`dia`, y ninguna del horario en pie), también está cerrado: sus horas nuevas nacen cerradas con ese cierre
 * (revisión de calidad de la tarea 12, M3 (a); por ejemplo, la tarde que se agrega a un feriado ya cerrado). Solo `dia`:
 * un cierre de la mañana no cierra la tarde. No si el turno se abrió después del cierre: alguna en pie, también una extra,
 * o alguna cancelada después del cierre (re-revisión, R1).
 */
export type TurnoCerrado = { cierre: ClassRow; quedan: { classId: string; slotId: string | null }[]; viejas: string[]; crear: HoraNueva[] };

/**
 * Lo que da `planDelDia` para una fecha (lo usan la vista previa y el guardado). Con el turno cerrado (`cerrado`), `cambios`
 * va vacío y `choque` en nulo: nada de lo que verían las alumnas cambia. `horaQueChoca`: con `choque`, la hora nueva que
 * se encimaría (la que el «Deshacer» de la semana deja sin crear, `aplicarFechas`).
 */
export type PlanDelDia = { delDia: ClassRow[]; cambios: CambioDeClase[]; choque: string | null; horaQueChoca: string | null; cerrado: TurnoCerrado | null };

/**
 * Si con el horario nuevo alguna hora de ese día sigue cerrada con «Cerrar este día» (el turno entero o una hora sola):
 * volver a abrirla trae el horario nuevo. Lo usa la vista previa (`cerrados`).
 */
export const dejaCerrada = (plan: PlanDelDia): boolean =>
  plan.cerrado
    ? plan.cerrado.quedan.length + plan.cerrado.crear.length > 0
    : plan.cambios.some((c) => c.tipo === 'cerrada' && (c.queda !== null || c.reemplaza !== null));

const enPieDelHorario = (c: ClassRow) => c.status === 'programada' && !c.extra;
const laPrimera = (xs: ClassRow[]) => [...xs].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.id.localeCompare(b.id))[0];

/**
 * Si el turno está cerrado (ver `TurnoCerrado`), qué le hace el horario nuevo; si no, nulo. `delOtroTurno`: las clases
 * del otro turno de esa fecha que aún no empiezan.
 */
function turnoCerrado(porEmpezar: ClassRow[], nuevas: HoraNueva[], delOtroTurno: ClassRow[]): TurnoCerrado | null {
  if (porEmpezar.some(enPieDelHorario)) return null;
  const porCierre = porEmpezar.filter((c) => c.status === 'cancelada' && CIERRES.includes(c.cancelOrigen as CancelOrigen));
  let cierre: ClassRow;
  if (porCierre.length > 0) cierre = laPrimera(porCierre);
  else {
    const diaCerrado = delOtroTurno.filter((c) => c.status === 'cancelada' && c.cancelOrigen === 'dia');
    if (diaCerrado.length === 0 || delOtroTurno.some(enPieDelHorario)) return null;
    cierre = laPrimera(diaCerrado);
    // Re-revisión de la tarea 12, R1: el turno se abrió después del cierre si tiene alguna en pie (también una extra) o
    // alguna cancelada después del cierre (estuvo en pie después de cerrar; por ejemplo, «Volver a abrir la tarde» y luego
    // un horario que la quita). Entonces no está cerrado.
    const cerroEn = cierre.cancelledAt?.getTime() ?? 0;
    if (porEmpezar.some((c) => c.status === 'programada' || (c.cancelledAt !== null && c.cancelledAt.getTime() > cerroEn))) return null;
  }
  const delHorario = porCierre.filter((c) => !c.extra && c.ajustadaAt === null);
  // Lo hecho a mano ocupa su hora: las extra, las ajustadas y las canceladas a mano (no las canceladas por un horario).
  const ocupadas = new Set(
    porEmpezar.filter((c) => !delHorario.includes(c) && !(c.status === 'cancelada' && c.cancelOrigen === 'horario')).map((c) => studioTime(c.startsAt)),
  );
  const quedan: TurnoCerrado['quedan'] = [];
  const crear: HoraNueva[] = [];
  const usadas = new Set<string>();
  for (const h of nuevas) {
    if (ocupadas.has(h.time)) continue;
    const igual = delHorario.find(
      (c) => !usadas.has(c.id) && studioTime(c.startsAt) === h.time && c.coachId === h.coachId && c.durationMinutes === h.durationMinutes,
    );
    if (igual) {
      usadas.add(igual.id);
      quedan.push({ classId: igual.id, slotId: h.slotId });
    } else crear.push(h);
  }
  return { cierre, quedan, viejas: delHorario.filter((c) => !usadas.has(c.id)).map((c) => c.id), crear };
}

/**
 * El plan de una fecha: las clases de ese día (todas, para revisar encimes), qué pasa con las del turno que aún no empiezan
 * (por su turno de origen, `turnoDeLaClase`; con quién tiene alumnas, leído aquí: al guardar, ya con las clases
 * bloqueadas) y las horas nuevas que no han pasado. `choque`: si el día quedaría encimado, el mensaje (el guardado no
 * sigue; la vista previa lo enseña). No escribe nada.
 * Con la regla del 2026-12-08 solo llegan fechas que las alumnas aún no ven (después de hoy + `abreDias`): ninguna clase
 * ya empezó ni ninguna hora nueva ya pasó. Los dos filtros con `now` no tienen hoy un caso real; protegen si alguien la
 * llama con otra fecha. Un turno cerrado con «Cerrar este día» sigue cerrado (`cerrado`, ver `TurnoCerrado`).
 */
export async function planDelDia(db: DbOrTx, fecha: string, turno: Turno, nuevas: HoraNueva[], now: Date): Promise<PlanDelDia> {
  const delDia = await db.select().from(classSession).where(eq(classSession.localDate, fecha));
  // Con alumnas, todas las en pie del día: también las del otro turno, para que el encime con una de ellas la nombre.
  const conAlumnas = await clasesConAlumnas(db, delDia.filter((c) => c.status === 'programada').map((c) => c.id));
  const sinEmpezar = delDia.filter((c) => c.startsAt.getTime() > now.getTime());
  const porEmpezar = sinEmpezar.filter((c) => turnoDeLaClase(c) === turno);
  // Con alumnas o abierta sola (F1) no se toca: alguien ya cuenta con ella, o las alumnas ya la ven y lo que ya ven va a pasar
  // (regla del usuario del 2026-12-08). `revisarEncimes` sigue con `conAlumnas`: de la sola no dice «tiene alumnas».
  const existentes = porEmpezar.map((c) => delTurno(c, conAlumnas.has(c.id) || (c.status === 'programada' && c.abiertaSolaAt !== null)));
  const porVenir = nuevas.filter((h) => studioInstant(fecha, h.time).getTime() > now.getTime());
  const cerrado = turnoCerrado(
    porEmpezar,
    porVenir,
    sinEmpezar.filter((c) => turnoDeLaClase(c) !== turno),
  );
  if (cerrado) return { delDia, cambios: [], choque: null, horaQueChoca: null, cerrado };
  const cambios = compararTurno(existentes, porVenir);
  const encime = revisarEncimes(fecha, delDia, cambios, conAlumnas);
  return { delDia, cambios, choque: encime?.mensaje ?? null, horaQueChoca: encime?.hora ?? null, cerrado: null };
}

/**
 * Cómo quedaría el día entero (las del otro turno y las ya empezadas, como están). Si una clase movida, con otra duración o
 * nueva se encimaría con otra, da el mensaje (y si la otra tiene alumnas, la nombra: esa no la cambia el horario) y la hora
 * nueva que se encima (`hora`; si las dos son nuevas, la más tarde). Un encime entre dos que no cambian no es de este
 * cambio y no lo frena.
 */
function revisarEncimes(
  fecha: string,
  delDia: ClassRow[],
  cambios: CambioDeClase[],
  conAlumnas: ReadonlySet<string>,
): { mensaje: string; hora: string } | null {
  const porClase = new Map<string, CambioDeClase>();
  for (const c of cambios) if (c.tipo !== 'crear') porClase.set(c.classId, c);
  type Tramo = { ini: number; fin: number; time: string; nuevo: boolean; conAlumnas: boolean };
  const tramo = (time: string, minutos: number, nuevo: boolean, conAlumnas = false): Tramo => {
    const ini = studioInstant(fecha, time).getTime();
    return { ini, fin: ini + minutos * MIN, time, nuevo, conAlumnas };
  };
  const tramos: Tramo[] = [];
  for (const c of delDia) {
    if (c.status !== 'programada') continue;
    const cambio = porClase.get(c.id);
    if (cambio?.tipo === 'cancelar') continue;
    if (cambio?.tipo === 'queda') tramos.push(tramo(cambio.nueva.time, cambio.nueva.durationMinutes, false));
    else if (cambio?.tipo === 'cambia') tramos.push(tramo(cambio.nueva.time, cambio.nueva.durationMinutes, cambio.mover || cambio.duracion));
    // No cambia (del otro turno, hecha a mano o con alumnas): si tiene alumnas, el mensaje la nombra.
    else tramos.push(tramo(studioTime(c.startsAt), c.durationMinutes, false, conAlumnas.has(c.id)));
  }
  for (const c of cambios) if (c.tipo === 'crear') tramos.push(tramo(c.nueva.time, c.nueva.durationMinutes, true));
  tramos.sort((a, b) => a.ini - b.ini);
  const dia = dayLabelShort(fecha).toLowerCase();
  for (let i = 0; i < tramos.length; i++) {
    for (let j = i + 1; j < tramos.length && tramos[j].ini < tramos[i].fin; j++) {
      const [a, b] = [tramos[i], tramos[j]];
      if (!a.nuevo && !b.nuevo) continue;
      const hora = (b.nuevo ? b : a).time;
      const fija = a.conAlumnas ? a : b.conAlumnas ? b : null;
      if (fija) {
        const otra = fija === a ? b : a;
        return {
          mensaje: `El ${dia} la clase de ${laHora(fija.time)} ya tiene alumnas y quedaría encimada con la de ${laHora(otra.time)} del horario nuevo. Para guardar, primero hay que moverla o cancelarla desde Clases.`,
          hora,
        };
      }
      return { mensaje: `El ${dia} quedarían encimadas la clase de ${laHora(a.time)} y la de ${laHora(b.time)}. Mueve o cancela una antes de guardar.`, hora };
    }
  }
  return null;
}

/**
 * Los candados de un cambio al horario, en el orden de siempre: el del día de cada fecha (`candadoDelDia`, el de «Mover
 * una clase», en orden de fecha), luego todas las clases de esas fechas (por id, en una sola consulta) y luego sus alumnas
 * (por id, las de `CON_ALGO`). Quien llama ya tiene `candadoDeDias` (y el guardado, antes, `luma:horario`). Pedirlos otra
 * vez no cambia nada. El «Deshacer» de la semana (`ponerAlDia`) no toma `luma:horario`: iría después de `candadoDeDias`,
 * al revés que `guardarHorario`, y podrían trabarse. Lee el horario sin él porque quien escribe `schedule_version` o
 * `schedule_slot` (hoy solo `guardarHorario`) toma `candadoDeDias` antes de escribir: quien escriba ahí tiene que hacerlo.
 * El guardado le pasa todas las fechas ya creadas desde `desde`, también las que las alumnas ya ven
 * (`fechasCreadasDesde`): borrar versiones vacía el renglón de sus clases, y así ninguna se bloquea después que sus
 * alumnas ni sin el candado de su día. Una clase que ya no existe (una extra deshecha antes de tomar el candado del día)
 * no sale en la consulta, como en `closeDay`.
 */
export async function bloquearFechas(tx: Tx, fechas: string[]): Promise<void> {
  if (fechas.length === 0) return;
  const dias = [...new Set(fechas)].sort();
  for (const f of dias) await candadoDelDia(tx, f);
  const siguen = (
    await tx.select({ id: classSession.id }).from(classSession).where(inArray(classSession.localDate, dias)).orderBy(asc(classSession.id)).for('no key update')
  ).map((c) => c.id);
  if (siguen.length === 0) return;
  const alumnas = await tx
    .selectDistinct({ id: booking.studentId })
    .from(booking)
    .where(and(inArray(booking.classId, siguen), inArray(booking.status, CON_ALGO)));
  for (const id of alumnas.map((a) => a.id).sort()) await lockStudentRow(tx, id);
}

/**
 * Aplica a las fechas ya creadas desde `desde` que las alumnas aún no ven (`fechasPorAplicar` con `ven`, lo que se leyó ya
 * con `candadoDeDias`) la versión que le toca a cada una (`horasPara`), turno por turno (decisión 4). Quien llama ya revisó
 * la fecha (`revisarDesde`), guardó la versión (con renglones nuevos) y tiene `luma:horario` y `candadoDeDias`. Si un día
 * quedaría encimado, no sigue (`UserFacingError` con el `choque` de `planDelDia`). Devuelve cuántas se movieron,
 * cambiaron de coach, se cancelaron y se crearon (un turno cerrado no cuenta: las alumnas no ven nada distinto).
 */
export async function aplicarTurno(
  tx: Tx,
  actor: StudioActor,
  input: { weekday: number; turno: Turno; desde: string },
  now: Date,
  ven: LoQueVen,
): Promise<ResumenCambio> {
  return aplicarFechas(tx, actor, await fechasPorAplicar(tx, input.desde, ven), input.turno, now);
}

const SIN_CAMBIOS: ResumenCambio = { mover: 0, coach: 0, cancelar: 0, crear: 0 };

/** Las horas del horario que valen en esa fecha y ese turno (de `horasPara`), para comparar. */
const horasDelTurno = (vigentes: Map<string, SlotVigente[]>, fecha: string, turno: Turno): HoraNueva[] =>
  (vigentes.get(fecha) ?? [])
    .filter((x) => x.turno === turno)
    .map((x) => ({ slotId: x.slotId, time: x.startTime, coachId: x.coachId, durationMinutes: x.durationMinutes }));

/**
 * Pone al día esas fechas (ya creadas, que las alumnas aún no ven), en ese turno, con la versión que le toca a cada una
 * (`horasPara`): lo de `aplicarTurno`. Lo hecho a mano y lo que tiene alumnas no se toca, y si un día quedaría encimado no
 * sigue (`UserFacingError` con el `choque` de `planDelDia`). Toma los candados de `bloquearFechas` (quien llama ya tiene
 * `candadoDeDias`; pedirlos otra vez no cambia nada).
 */
export async function aplicarFechas(tx: Tx, actor: StudioActor, dias: string[], turno: Turno, now: Date): Promise<ResumenCambio> {
  let total = SIN_CAMBIOS;
  if (dias.length === 0) return total;
  const fechas = [...dias].sort();
  await bloquearFechas(tx, fechas);
  const vigentes = await horasPara(tx, fechas[0], fechas[fechas.length - 1]);
  for (const fecha of fechas) total = sumarResumen(total, await aplicarFecha(tx, actor, fecha, turno, horasDelTurno(vigentes, fecha, turno), now));
  return total;
}

/**
 * Un turno de una fecha. Con `noEntraron` (el «Deshacer», que nunca se traba), en lugar de no seguir por un encime deja
 * fuera la hora nueva que se encimaría (`horaQueChoca`; la clase con la que choca se queda), la anota ahí y vuelve a armar
 * el día. Si la que choca es una clase del horario que solo se alarga, se queda sin pareja y se cancela (revisión del caso
 * 1, m1: raro, queda escrito). Un turno cerrado no cuenta en el resumen.
 */
async function aplicarFecha(
  tx: Tx,
  actor: StudioActor,
  fecha: string,
  turno: Turno,
  horas: HoraNueva[],
  now: Date,
  noEntraron?: { fecha: string; hora: string }[],
): Promise<ResumenCambio> {
  let nuevas = horas;
  let plan = await planDelDia(tx, fecha, turno, nuevas, now);
  // Termina: cada vuelta quita una hora nueva (la que choca siempre es una de ellas).
  while (plan.choque && noEntraron && plan.horaQueChoca && nuevas.some((h) => h.time === plan.horaQueChoca)) {
    const hora = plan.horaQueChoca;
    noEntraron.push({ fecha, hora });
    nuevas = nuevas.filter((h) => h.time !== hora);
    plan = await planDelDia(tx, fecha, turno, nuevas, now);
  }
  if (plan.choque) throw new UserFacingError(plan.choque);
  if (plan.cerrado) {
    await aplicarCerrado(tx, fecha, plan.cerrado);
    return SIN_CAMBIOS;
  }
  await aplicarDia(tx, actor, fecha, plan.cambios, now);
  return resumirCambios(plan.cambios);
}

/**
 * Lo que hizo `ponerAlDia`: cuántas clases cambió (`resumen`), las horas nuevas que no se crearon porque se encimaban con
 * una clase extra o movida a mano (esa clase se queda) y los días que se quedaron como estaban porque ponerlos al día
 * falló (`motivo`: el mensaje del error; por ejemplo, la coach del horario ya no está en el equipo).
 */
export type PuestaAlDia = {
  resumen: ResumenCambio;
  horasQueNoEntraron: { fecha: string; hora: string }[];
  diasSinPonerAlDia: { fecha: string; motivo: string }[];
};

/**
 * El «Deshacer» de la semana: pone al día con el horario que vale en cada uno los días que vuelve a cerrar (mañana y
 * tarde, con `aplicarFecha`): un cambio de horario guardado mientras estaban abiertos se los saltó (caso 1 de Fable de la
 * 2b, decisión del usuario del 2026-12-08). Nunca se traba (decisión del usuario del 2026-12-08): una hora nueva que se
 * encimaría no se crea (`horasQueNoEntraron`), y cada día va en su propio punto de guardado: si ponerlo al día falla con
 * un `UserFacingError`, ese día se regresa entero (también su otro turno y los avisos a las coaches) y sale en
 * `diasSinPonerAlDia`. Otro error sí tumba todo. Mañana y luego tarde: una hora de la mañana que chocaría con una clase de
 * la tarde que la tarde va a mover se queda fuera (revisión del caso 1, m2; raro: los turnos se parten a las 2 PM). Con
 * todo igual al horario vigente no escribe nada distinto: cada clase se queda (`queda`) con su renglón. Candados: los de
 * `bloquearFechas` (ver ahí por qué sin `luma:horario`).
 */
export async function ponerAlDia(tx: Tx, actor: StudioActor, dias: string[], now: Date): Promise<PuestaAlDia> {
  const out: PuestaAlDia = { resumen: SIN_CAMBIOS, horasQueNoEntraron: [], diasSinPonerAlDia: [] };
  if (dias.length === 0) return out;
  const fechas = [...dias].sort();
  await bloquearFechas(tx, fechas);
  const vigentes = await horasPara(tx, fechas[0], fechas[fechas.length - 1]);
  for (const fecha of fechas) {
    const noEntraron: { fecha: string; hora: string }[] = [];
    try {
      const resumen = await tx.transaction(async (sp) => {
        let suma = SIN_CAMBIOS;
        for (const turno of TURNOS) suma = sumarResumen(suma, await aplicarFecha(sp, actor, fecha, turno, horasDelTurno(vigentes, fecha, turno), now, noEntraron));
        return suma;
      });
      out.resumen = sumarResumen(out.resumen, resumen);
      out.horasQueNoEntraron.push(...noEntraron);
    } catch (err) {
      if (!(err instanceof UserFacingError)) throw err;
      out.diasSinPonerAlDia.push({ fecha, motivo: err.message });
    }
  }
  return out;
}

const filaDe = async (tx: Tx, id: string): Promise<ClassRow> => (await tx.select().from(classSession).where(eq(classSession.id, id)))[0];

/**
 * Los cambios de una fecha que las alumnas aún no ven, ya revisados (sin encimes al final). Ninguna clase que se toca tiene
 * alumnas (las que tienen son `conAlumnas` y no se tocan): no hay avisos a las alumnas. Cancelar, mover y cambiar la coach
 * sí le avisan a la coach en la campana del panel (`avisarCoach`, dentro de cada `*InTx`). Orden: cancelar, cambiar coach,
 * acortar, mover de una en una sin chocar, duración y renglón nuevos, crear, y las cerradas con el día (`cerrada`, sin
 * avisos). Una que se mueve y cambia de coach se mueve primero sin aviso y luego cambia de coach ya a la hora nueva: a la
 * coach de antes le llega «Ya no das la clase de [la hora que conocía]» y a la nueva «Te toca la clase de [la hora
 * nueva]» (revisión de calidad de la tarea 12, M4; antes la nueva recibía la hora vieja y luego «pasó a»). Nada queda
 * marcado como ajustado.
 */
async function aplicarDia(tx: Tx, actor: StudioActor, fecha: string, cambios: CambioDeClase[], now: Date) {
  const cambian = cambios.filter((c): c is Extract<CambioDeClase, { tipo: 'cambia' }> => c.tipo === 'cambia');
  // 1. Las del horario que se quedan sin hora (sin alumnas): como «Cancelar una clase», con `cancel_origen = 'horario'`. No
  //    se borran: la app de la alumna no enseña canceladas, y así queda quién y cómo (decidido el 2026-12-08).
  for (const c of cambios) if (c.tipo === 'cancelar') await cancelClassInTx(tx, actor, await filaDe(tx, c.classId), undefined, now, 'horario');
  // 2. Otra coach (las que también se mueven, al moverlas).
  for (const c of cambian) if (c.coach && !c.mover) await changeCoachInTx(tx, actor, await filaDe(tx, c.classId), c.nueva.coachId, now, { manual: false });
  // 3. Las que se acortan, antes de mover: dejan lugar.
  for (const c of cambian) {
    if (c.duracion && c.nueva.durationMinutes < (await filaDe(tx, c.classId)).durationMinutes) {
      await tx.update(classSession).set({ durationMinutes: c.nueva.durationMinutes }).where(eq(classSession.id, c.classId));
    }
  }
  // 4. Mover de una en una: siempre una cuya hora nueva no choque con otra en pie ese día (como lo revisa «Mover una clase»).
  const porMover = cambian.filter((c) => c.mover);
  while (porMover.length > 0) {
    const enPie = await tx
      .select({ id: classSession.id, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes })
      .from(classSession)
      .where(and(eq(classSession.localDate, fecha), eq(classSession.status, 'programada')));
    const cabe = (c: (typeof porMover)[number]) => {
      const propia = enPie.find((o) => o.id === c.classId)!;
      const ini = studioInstant(fecha, c.nueva.time).getTime();
      const fin = ini + propia.durationMinutes * MIN;
      return enPie.every((o) => o.id === c.classId || o.startsAt.getTime() >= fin || o.startsAt.getTime() + o.durationMinutes * MIN <= ini);
    };
    const i = porMover.findIndex(cabe);
    if (i < 0) throw new UserFacingError(`El ${dayLabelShort(fecha).toLowerCase()} no se pudieron acomodar las clases. Mueve una a mano y vuelve a guardar.`);
    const [c] = porMover.splice(i, 1);
    const antes = await filaDe(tx, c.classId);
    const { cls: movida } = await moveClassInTx(tx, actor, antes, c.nueva.time, now, { manual: false, avisar: !c.coach });
    if (c.coach) await changeCoachInTx(tx, actor, movida, c.nueva.coachId, now, { manual: false, antes: antes.startsAt });
  }
  // 5. La duración nueva y el renglón de la versión nueva. Y la titular, que es la coach del horario (4c §3), aunque la clase
  //    se quede igual: la versión anterior de la app, con la base ya migrada, cambia `coach_id` y deja la titular de antes, que
  //    parecería una suplencia. Una ajustada a mano nunca llega aquí (es `mano`): su suplencia sigue.
  for (const c of cambios) {
    if (c.tipo === 'queda' || c.tipo === 'cambia') {
      await tx.update(classSession).set({ durationMinutes: c.nueva.durationMinutes, slotId: c.nueva.slotId, coachTitularId: c.nueva.coachId }).where(eq(classSession.id, c.classId));
    }
  }
  // 6. Las horas nuevas sin pareja, cada una con su renglón.
  const crear = cambios.filter((c): c is Extract<CambioDeClase, { tipo: 'crear' }> => c.tipo === 'crear');
  if (crear.length > 0) {
    await tx.insert(classSession).values(
      crear.map((c) => ({ slotId: c.nueva.slotId, localDate: fecha, startsAt: studioInstant(fecha, c.nueva.time), durationMinutes: c.nueva.durationMinutes, coachId: c.nueva.coachId })),
    );
  }
  // 7. Las del horario cerradas con el día (`cerrada`): siguen canceladas, sin avisos (la coach ya supo del cierre).
  for (const c of cambios) {
    if (c.tipo !== 'cerrada') continue;
    if (c.queda) {
      await tx.update(classSession).set({ slotId: c.queda.slotId, coachTitularId: c.queda.coachId }).where(eq(classSession.id, c.classId));
      continue;
    }
    const vieja = await filaDe(tx, c.classId);
    await tx.update(classSession).set({ cancelOrigen: 'horario' }).where(eq(classSession.id, c.classId));
    if (c.reemplaza) await tx.insert(classSession).values(cerradaComo(fecha, c.reemplaza, vieja));
  }
}

/** Una clase del horario nuevo que nace cerrada como `cierre` (quién, cuándo, cómo y su motivo). */
const cerradaComo = (fecha: string, h: HoraNueva, cierre: ClassRow): typeof classSession.$inferInsert => ({
  slotId: h.slotId,
  localDate: fecha,
  startsAt: studioInstant(fecha, h.time),
  durationMinutes: h.durationMinutes,
  coachId: h.coachId,
  status: 'cancelada',
  cancelledAt: cierre.cancelledAt,
  cancelledBy: cierre.cancelledBy,
  cancelReason: cierre.cancelReason,
  cancelOrigen: cierre.cancelOrigen,
});

/**
 * Un turno cerrado (`TurnoCerrado`): todo sigue cancelado y sin avisos (nadie tiene lugar en una clase cancelada y la
 * coach ya supo del cierre). Las que se quedan toman el renglón nuevo y su titular es quien las da, la del horario (nunca son
 * ajustadas; ver el paso 5 de `aplicarDia`); las viejas pasan a canceladas por el horario; las
 * horas nuevas se crean cerradas con el mismo cierre (quién, cuándo, cómo y su motivo).
 */
async function aplicarCerrado(tx: Tx, fecha: string, plan: TurnoCerrado) {
  for (const q of plan.quedan) await tx.update(classSession).set({ slotId: q.slotId, coachTitularId: sql`${classSession.coachId}` }).where(eq(classSession.id, q.classId));
  if (plan.viejas.length > 0) await tx.update(classSession).set({ cancelOrigen: 'horario' }).where(inArray(classSession.id, plan.viejas));
  if (plan.crear.length > 0) await tx.insert(classSession).values(plan.crear.map((h) => cerradaComo(fecha, h, plan.cierre)));
}
