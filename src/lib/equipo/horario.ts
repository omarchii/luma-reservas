import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { marcaDe } from '@/lib/ajustes/marca';
import { loadEstudio } from '@/lib/alumna/estudio';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import {
  fechasPorAplicar,
  fechasSinVer,
  loQueVen,
  planDelDia,
  resumirCambios,
  revisarDesde,
  sumarResumen,
  type HoraNueva,
  type LoQueVen,
  type ResumenCambio,
} from '@/lib/booking/horario-cambio';
import { addDays, isRealDate, laHora, studioTime, weekdayOf } from '@/lib/booking/time';
import { TURNOS, turnoDe, type Turno } from '@/lib/booking/turno';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { puede, type Equipo } from './acceso';

/*
 * El horario de siempre, por turnos (decisiones 3, 4 y 13 del plan de la 2b; sección 11 de la spec del panel). Cada turno
 * (día y mañana o tarde) tiene versiones con la fecha desde la que valen. Leer, la vista previa y guardar piden
 * «Cambiar el horario y los reformers» (`horario.editar`). Lo que se guarda compara la marca de cada turno.
 */

export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutosDe = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export type HoraDelTurno = { time: string; coachId: string; durationMinutes: number };
/** Un turno: sus horas de hoy, los cambios guardados para después y la marca (de todas sus versiones). */
export type TurnoHorario = { weekday: number; turno: Turno; hoy: HoraDelTurno[]; cambios: { desde: string; horas: HoraDelTurno[] }[]; marca: string };
export type HorarioEquipo = {
  /** Lunes a domingo, mañana y tarde: 14. */
  turnos: TurnoHorario[];
  /**
   * Por día de la semana, las tres primeras fechas que las alumnas aún no ven: las que ofrece «desde el…» (regla del
   * usuario del 2026-12-08; el dibujo ofrecía «las tres que siguen»).
   */
  fechas: { weekday: number; opciones: string[] }[];
  /** Las fichas de instructora que siguen en el equipo, en su orden. */
  coaches: CoachView[];
  /** Cuántos días ven las alumnas, hasta qué día llega hoy y su marca (tarea 13). */
  abreDias: { valor: number; hasta: string; marca: string };
};

/** Lo que llega para cambiar un turno desde una fecha. Sin horas, se quita el turno (y `coachId` no importa). */
export type EntradaHorario = { weekday: number; turno: Turno; desde: string; coachId: string | null; horas: string[]; durationMinutes?: number };
export type Revisada = { weekday: number; turno: Turno; desde: string; coach: { id: string; name: string } | null; horas: string[]; durationMinutes: number };

export type VersionDelTurno = { id: string; weekday: number; turno: Turno; desde: string; horas: HoraDelTurno[] };

/** Las versiones (de un turno, o todas), de la más vieja a la más nueva, con sus horas en orden. */
export async function versionesDe(db: DbOrTx, donde?: { weekday: number; turno: Turno }): Promise<VersionDelTurno[]> {
  const vs = await db
    .select()
    .from(scheduleVersion)
    .where(donde ? and(eq(scheduleVersion.weekday, donde.weekday), eq(scheduleVersion.turno, donde.turno)) : undefined)
    .orderBy(asc(scheduleVersion.desde));
  if (vs.length === 0) return [];
  const slots = await db
    .select()
    .from(scheduleSlot)
    .where(and(inArray(scheduleSlot.versionId, vs.map((v) => v.id)), eq(scheduleSlot.active, true)))
    .orderBy(asc(scheduleSlot.startTime));
  return vs.map((v) => ({
    id: v.id,
    weekday: v.weekday,
    turno: v.turno as Turno,
    desde: v.desde,
    horas: slots.filter((x) => x.versionId === v.id).map((x) => ({ time: x.startTime, coachId: x.coachId, durationMinutes: x.durationMinutes })),
  }));
}

/**
 * Un turno como lo ve la pantalla. `hoy`: la versión con el `desde` más alto que no pasa de hoy. `cambios`: las de después
 * que cambian algo respecto a la anterior (una versión igual a la de antes existe para que sus renglones sean nuevos; no se
 * enseña). La marca es la de todas sus versiones: no cambia sola al pasar el día.
 */
export function turnoHorario(weekday: number, turno: Turno, todas: VersionDelTurno[], today: string): TurnoHorario {
  const suyas = todas.filter((v) => v.weekday === weekday && v.turno === turno);
  const cambios: TurnoHorario['cambios'] = [];
  suyas.forEach((v, i) => {
    if (v.desde > today && (i === 0 || marcaDe(v.horas) !== marcaDe(suyas[i - 1].horas))) cambios.push({ desde: v.desde, horas: v.horas });
  });
  return {
    weekday,
    turno,
    hoy: suyas.filter((v) => v.desde <= today).at(-1)?.horas ?? [],
    cambios,
    marca: marcaDe(suyas.map((v) => ({ desde: v.desde, horas: v.horas }))),
  };
}

/** El horario para la pantalla de Ajustes: los turnos, las fechas que ofrece, las coaches y `abreDias`. */
export async function leerHorario(db: DbOrTx, e: Equipo, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<HorarioEquipo> {
  puede(e, 'horario.editar');
  // Lo que ven las alumnas, con la misma cuenta que la vista previa y el guardado.
  const ven = await loQueVen(db, now);
  const todas = await versionesDe(db);
  const semana = [0, 1, 2, 3, 4, 5, 6];
  const turnos = semana.flatMap((w) => TURNOS.map((t) => turnoHorario(w, t, todas, ven.today)));
  const fechas = semana.map((weekday) => ({ weekday, opciones: fechasSinVer(weekday, ven) }));
  const ids = await db
    .select({ id: teamMember.id })
    .from(teamMember)
    .where(and(eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
    .orderBy(asc(teamMember.sortOrder));
  const coaches = await coachViews(db, ids.map((c) => c.id), opts.storage);
  const { abreDias } = ven.rules;
  return { turnos, fechas, coaches, abreDias: { valor: abreDias, hasta: addDays(ven.today, abreDias), marca: marcaDe(abreDias) } };
}

/**
 * Revisa lo que llega para cambiar un turno. Los mensajes hablan de lo que hay que corregir, con su campo. `ven`: lo que ven
 * las alumnas (`loQueVen`; al guardar, leído ya con `candadoDeDias`): la fecha tiene que ser una que aún no ven
 * (`revisarDesde`, regla del usuario del 2026-12-08).
 */
export async function revisarEntrada(db: DbOrTx, input: EntradaHorario, now: Date, ven: LoQueVen): Promise<Revisada> {
  const today = ven.today;
  if (!Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) throw new UserFacingError('Revisa el día.');
  if (input.turno !== 'manana' && input.turno !== 'tarde') throw new UserFacingError('Revisa el turno.');
  if (typeof input.desde !== 'string' || !isRealDate(input.desde)) throw new UserFacingError('Revisa la fecha.', 'desde');
  if (weekdayOf(input.desde) !== input.weekday) throw new UserFacingError(`Esa fecha no cae en ${DIAS[input.weekday]}.`, 'desde');
  if (input.desde < today) throw new UserFacingError('Esa fecha ya pasó.', 'desde');
  if (input.desde > addDays(today, 365)) throw new UserFacingError('Elige una fecha de aquí a un año.', 'desde');
  revisarDesde(input.desde, ven);
  if (!Array.isArray(input.horas) || input.horas.some((h) => typeof h !== 'string' || !HORA.test(h))) throw new UserFacingError('Revisa las horas.', 'horas');
  const horas = [...input.horas].sort();
  if (new Set(horas).size !== horas.length) throw new UserFacingError('Hay una hora repetida.', 'horas');
  if (horas.some((h) => turnoDe(h) !== input.turno)) {
    throw new UserFacingError(
      input.turno === 'manana' ? 'Las clases de la mañana empiezan antes de las 2:00 PM.' : 'Las clases de la tarde empiezan a las 2:00 PM o después.',
      'horas',
    );
  }
  // La más común de las horas que valen esta semana (tarea 4: `loadEstudio(db, now)`), no la de versiones viejas o futuras.
  const durationMinutes = input.durationMinutes ?? (await loadEstudio(db, now)).minutos;
  if (!Number.isInteger(durationMinutes) || durationMinutes < 30 || durationMinutes > 120) throw new UserFacingError('La clase dura de 30 a 120 minutos.', 'durationMinutes');
  let coach: Revisada['coach'] = null;
  if (horas.length > 0) {
    if (!input.coachId) throw new UserFacingError('Elige quién da la clase.', 'coachId');
    // Solo fichas de instructora que siguen en el equipo (como `changeClassCoach`).
    const [c] = isUuid(input.coachId)
      ? await db
          .select({ id: teamMember.id, name: teamMember.name })
          .from(teamMember)
          .where(and(eq(teamMember.id, input.coachId), eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
      : [];
    if (!c) throw new UserFacingError('No encontramos a esa coach.', 'coachId');
    coach = c;
  }
  for (const h of horas) {
    if (minutosDe(h) + durationMinutes > 24 * 60) throw new UserFacingError(`A ${laHora(h)} la clase terminaría al día siguiente.`, 'horas');
  }
  for (let i = 1; i < horas.length; i++) {
    if (minutosDe(horas[i - 1]) + durationMinutes > minutosDe(horas[i])) throw new UserFacingError(`Las clases de ${laHora(horas[i - 1])} y de ${laHora(horas[i])} se enciman.`, 'horas');
  }
  return { weekday: input.weekday, turno: input.turno, desde: input.desde, coach, horas, durationMinutes };
}

/** Las horas nuevas para comparar (en la vista previa aún no tienen renglón). */
export const nuevasDe = (v: Revisada): HoraNueva[] => v.horas.map((time) => ({ slotId: null, time, coachId: v.coach!.id, durationMinutes: v.durationMinutes }));

export type VistaPrevia = ResumenCambio & {
  /** Desde qué fecha vale (ya revisada: las alumnas aún no la ven). */
  desde: string;
  /**
   * Las clases ya creadas que se quedan como están porque ya tienen alumnas (reserva o lista de espera) y no son como el
   * horario nuevo, por fecha y hora. Se cambian una por una desde Clases.
   */
  seQuedan: { classId: string; fecha: string; time: string }[];
  /** Lo que impide guardar (el día quedaría encimado), con el mismo mensaje que daría guardar; `null` si se puede. */
  choque: string | null;
  /** Ninguna fecha ya creada que las alumnas aún no vean: solo se guarda y el reloj lo arma después. */
  soloSeGuarda: boolean;
};

/**
 * Lo que haría guardar este cambio a las clases ya creadas que las alumnas aún no ven, sin escribir nada. Da los mismos
 * errores de la entrada que guardar (también «Las alumnas ya ven ese día…»); un encime no es error aquí: sale en `choque`.
 */
export async function vistaPreviaHorario(db: DbOrTx, e: Equipo, input: EntradaHorario, now: Date): Promise<VistaPrevia> {
  puede(e, 'horario.editar');
  const ven = await loQueVen(db, now);
  const v = await revisarEntrada(db, input, now, ven);
  const fechas = await fechasPorAplicar(db, v.desde, ven);
  let total: ResumenCambio = { mover: 0, coach: 0, cancelar: 0, crear: 0 };
  const seQuedan: VistaPrevia['seQuedan'] = [];
  let choque: string | null = null;
  for (const fecha of fechas) {
    const plan = await planDelDia(db, fecha, v.turno, v.coach ? nuevasDe(v) : [], now);
    total = sumarResumen(total, resumirCambios(plan.cambios));
    for (const c of plan.cambios) {
      if (c.tipo !== 'conAlumnas') continue;
      const cls = plan.delDia.find((x) => x.id === c.classId)!;
      seQuedan.push({ classId: c.classId, fecha, time: studioTime(cls.startsAt) });
    }
    if (!choque) choque = plan.choque;
  }
  seQuedan.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.time.localeCompare(b.time));
  return { ...total, desde: v.desde, seQuedan, choque, soloSeGuarda: fechas.length === 0 };
}
