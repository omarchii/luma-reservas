import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { diaAbierto, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { loadEstudio } from '@/lib/alumna/estudio';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { logAudit } from '@/lib/audit';
import { candadoDeDias } from '@/lib/booking/abrir-dias';
import { coachShortName } from '@/lib/booking/coach-name';
import { inBookingTx, pgConstraint } from '@/lib/booking/core';
import {
  aplicarTurno,
  bloquearFechas,
  dejaCerrada,
  fechasCreadasDesde,
  fechasPorAplicar,
  fechasQueSeQuedan,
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
import { HORA, UNA_POR_HORA, YA_HAY_OTRA } from '@/lib/booking/class-move';
import { guardarReglasTx } from '@/lib/booking/rules';
import { addDays, dayLabelShort, isRealDate, laHora, studioDate, studioTime, timeLabel, weekdayOf } from '@/lib/booking/time';
import { MAX_COACHES_TURNO, SON_CUATRO, TURNOS, turnoDe, type Turno } from '@/lib/booking/turno';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { DIAS } from '@/lib/fechas-es';
import type { PhotoStorage } from '@/lib/photos/storage';
import { minutesOf } from '@/lib/settings/hours';
import { joinEs } from '@/lib/text';
import { isUuid } from '@/lib/validation';
import { puede, type Equipo } from './acceso';

/*
 * El horario de siempre, por turnos (decisiones 3, 4 y 13 del plan de la 2b; sección 11 de la spec del panel). Cada turno
 * (día y mañana o tarde) tiene versiones con la fecha desde la que valen. Leer, la vista previa y guardar piden
 * «Cambiar el horario y los reformers» (`horario.editar`). Lo que se guarda compara la marca de cada turno.
 */

export { DIAS };
export { MAX_COACHES_TURNO, SON_CUATRO };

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

/** Una hora del turno con quien la da (F3: cada hora con su coach, hasta `MAX_COACHES_TURNO` coaches distintas). */
export type HoraTurno = { hora: string; coachId: string };
/** Lo que llega para cambiar un turno desde una fecha. Sin horas, se quita el turno. */
export type EntradaHorario = { weekday: number; turno: Turno; desde: string; horas: HoraTurno[]; durationMinutes?: number };
/** Ya revisada: sin horas (se quita el turno), sin duración; con horas, cada una con su coach, y la duración. */
export type Revisada = { weekday: number; turno: Turno; desde: string } & (
  | { horas: []; durationMinutes: null }
  | { horas: { time: string; coach: { id: string; name: string } }[]; durationMinutes: number }
);

export type VersionDelTurno = { id: string; weekday: number; turno: Turno; desde: string; horas: HoraDelTurno[] };

/**
 * Las versiones (de un turno, o todas), de la más vieja a la más nueva, con sus horas en orden. En una sola consulta: si
 * alguien guarda a la vez, no salen versiones de un estado sin sus horas.
 */
export async function versionesDe(db: DbOrTx, donde?: { weekday: number; turno: Turno }): Promise<VersionDelTurno[]> {
  const filas = await db
    .select({ v: scheduleVersion, slot: scheduleSlot })
    .from(scheduleVersion)
    .leftJoin(scheduleSlot, and(eq(scheduleSlot.versionId, scheduleVersion.id), eq(scheduleSlot.active, true)))
    .where(donde ? and(eq(scheduleVersion.weekday, donde.weekday), eq(scheduleVersion.turno, donde.turno)) : undefined)
    .orderBy(asc(scheduleVersion.desde), asc(scheduleVersion.id), asc(scheduleSlot.startTime));
  const out = new Map<string, VersionDelTurno>();
  for (const { v, slot } of filas) {
    let version = out.get(v.id);
    if (!version) {
      version = { id: v.id, weekday: v.weekday, turno: v.turno as Turno, desde: v.desde, horas: [] };
      out.set(v.id, version);
    }
    if (slot) version.horas.push({ time: slot.startTime, coachId: slot.coachId, durationMinutes: slot.durationMinutes });
  }
  return [...out.values()];
}

/** La versión de un turno que vale en `fecha` (la del `desde` más alto que no la pasa) y las que vienen después. */
const desdeLaFecha = (versiones: VersionDelTurno[], fecha: string): VersionDelTurno[] => {
  const vigente = versiones.filter((v) => v.desde <= fecha).at(-1);
  return [...(vigente ? [vigente] : []), ...versiones.filter((v) => v.desde > fecha)];
};

/** La duración más común de unas horas (la primera, si empatan); `null` sin horas. */
export function duracionDe(horas: HoraDelTurno[]): number | null {
  const n = new Map<number, number>();
  for (const h of horas) n.set(h.durationMinutes, (n.get(h.durationMinutes) ?? 0) + 1);
  let mejor: number | null = null;
  for (const [d, k] of n) if (mejor === null || k > n.get(mejor)!) mejor = d;
  return mejor;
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
  if (
    !Array.isArray(input.horas) ||
    input.horas.some((h) => !h || typeof h.hora !== 'string' || !HORA.test(h.hora) || typeof h.coachId !== 'string' || h.coachId === '')
  ) {
    throw new UserFacingError('Revisa las horas.', 'horas');
  }
  const pedidas = [...input.horas].sort((a, b) => a.hora.localeCompare(b.hora));
  const horas = pedidas.map((h) => h.hora);
  // Una hora la da una sola coach: dos renglones con la misma hora son una hora repetida.
  if (new Set(horas).size !== horas.length) throw new UserFacingError('Hay una hora repetida.', 'horas');
  if (horas.some((h) => turnoDe(h) !== input.turno)) {
    throw new UserFacingError(
      input.turno === 'manana' ? 'Las clases de la mañana empiezan antes de las 2:00 PM.' : 'Las clases de la tarde empiezan a las 2:00 PM o después.',
      'horas',
    );
  }
  const base = { weekday: input.weekday, turno: input.turno, desde: input.desde };
  // Sin horas se quita el turno: la duración no importa.
  if (horas.length === 0) return { ...base, horas: [], durationMinutes: null };
  // Sin duración, la del propio turno en esa fecha (editar solo las horas no le cambia la duración); si el turno no tenía
  // horas, la más común de las horas que valen esta semana (tarea 4: `loadEstudio(db, now)`).
  const propio = desdeLaFecha(await versionesDe(db, { weekday: input.weekday, turno: input.turno }), input.desde)[0];
  const durationMinutes = input.durationMinutes ?? duracionDe(propio?.horas ?? []) ?? (await loadEstudio(db, now)).minutos;
  if (!Number.isInteger(durationMinutes) || durationMinutes < 30 || durationMinutes > 120) throw new UserFacingError('La clase dura de 30 a 120 minutos.', 'durationMinutes');
  const ids = [...new Set(pedidas.map((h) => h.coachId))];
  if (ids.length > MAX_COACHES_TURNO) throw new UserFacingError(SON_CUATRO, 'horas');
  // Solo fichas de instructora que siguen en el equipo (como `changeClassCoach`).
  const coaches = ids.every(isUuid)
    ? await db
        .select({ id: teamMember.id, name: teamMember.name })
        .from(teamMember)
        .where(and(inArray(teamMember.id, ids), eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
    : [];
  if (coaches.length !== ids.length) throw new UserFacingError('No encontramos a esa coach.', 'horas');
  for (const h of horas) {
    if (minutesOf(h) + durationMinutes > 24 * 60) throw new UserFacingError(`A ${laHora(h)} la clase terminaría al día siguiente.`, 'horas');
  }
  for (let i = 1; i < horas.length; i++) {
    if (minutesOf(horas[i - 1]) + durationMinutes > minutesOf(horas[i])) throw new UserFacingError(`Las clases de ${laHora(horas[i - 1])} y de ${laHora(horas[i])} se enciman.`, 'horas');
  }
  await revisarOtroTurno(db, input.weekday, input.turno, input.desde, horas, durationMinutes);
  const porId = new Map(coaches.map((c) => [c.id, c]));
  return { ...base, horas: pedidas.map((h) => ({ time: h.hora, coach: porId.get(h.coachId)! })), durationMinutes };
}

/**
 * Las horas nuevas no se enciman con las del otro turno de ese día: con la versión que vale en `desde` ni con las que ya
 * están guardadas para después (guardar este turno quita sus versiones posteriores, así que lo nuevo vale con todas ellas).
 * Se revisa aquí y no solo en las fechas ya creadas (revisión de la tarea 11, I2): así la misma entrada se acepta o no sin
 * importar la fecha, también cuando solo se guarda. El horario no toca clases hechas a mano; un encime con una de ellas lo
 * dice `planDelDia` en las fechas ya creadas.
 */
export async function revisarOtroTurno(db: DbOrTx, weekday: number, turno: Turno, desde: string, horas: string[], durationMinutes: number): Promise<void> {
  const otro: Turno = turno === 'manana' ? 'tarde' : 'manana';
  for (const v of desdeLaFecha(await versionesDe(db, { weekday, turno: otro }), desde)) {
    for (const h of horas) {
      const [ini, fin] = [minutesOf(h), minutesOf(h) + durationMinutes];
      const o = v.horas.find((x) => minutesOf(x.time) < fin && ini < minutesOf(x.time) + x.durationMinutes);
      if (!o) continue;
      const cuando = v.desde > desde ? ` desde el ${dayLabelShort(v.desde).toLowerCase()}` : '';
      throw new UserFacingError(`La clase de ${laHora(h)} se encimaría con la de ${laHora(o.time)} del turno de la ${otro === 'manana' ? 'mañana' : 'tarde'}${cuando}.`, 'horas');
    }
  }
}

/** Las horas de lo revisado, cada una con su coach y la duración del turno. Sin horas, ninguna. */
function horasDeLaRevisada(v: Revisada): HoraDelTurno[] {
  if (v.durationMinutes === null) return [];
  const durationMinutes = v.durationMinutes;
  return v.horas.map((h) => ({ time: h.time, coachId: h.coach.id, durationMinutes }));
}

/** Las horas nuevas para comparar (en la vista previa aún no tienen renglón). Sin horas, ninguna. */
export const nuevasDe = (v: Revisada): HoraNueva[] => horasDeLaRevisada(v).map((h) => ({ slotId: null, ...h }));

/** «José, 6:00 PM; Andy, 7:00 PM y 8:00 PM» (la bitácora): cada coach con sus horas, en el orden de su primera hora. */
function quienDaQue(v: Revisada): string {
  const grupos: { id: string; name: string; horas: string[] }[] = [];
  for (const h of v.horas) {
    const g = grupos.find((x) => x.id === h.coach.id);
    if (g) g.horas.push(h.time);
    else grupos.push({ id: h.coach.id, name: h.coach.name, horas: [h.time] });
  }
  return grupos.map((g) => `${coachShortName(g.name)}, ${joinEs(g.horas.map(timeLabel))}`).join('; ');
}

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
  /**
   * Las fechas (en orden) donde alguna hora del horario nuevo sigue cerrada con «Cerrar este día» (el turno entero o una
   * hora sola, `dejaCerrada`): solo informa, no cambia los números. La pantalla puede decir «El lun 21 dic está cerrado:
   * sigue cerrado y, si se vuelve a abrir, trae este horario.».
   */
  cerrados: string[];
  /**
   * Las fechas (en orden) desde `desde` que el cambio se salta porque las alumnas ya las ven: se abrieron antes («Abrir
   * ya», la semana o al bajar «cuántos días ven»; `fechasQueSeQuedan`). No cuentan en los números ni en `seQuedan`. La
   * pantalla puede decir «El mar 22 dic ya lo ven las alumnas: se queda como está; cámbialo desde Clases.». Si su
   * «Deshacer» lo vuelve a cerrar, se pone al día con este horario. Caso 1 de Fable de la 2b, decisión del usuario del
   * 2026-12-08.
   */
  diasQueSeQuedan: string[];
};

/**
 * Lo que haría guardar este cambio a las clases ya creadas que las alumnas aún no ven, sin escribir nada. Da los mismos
 * errores de la entrada que guardar (también «Las alumnas ya ven ese día…» y el encime con las horas del otro turno, que
 * es error del campo `horas`, `revisarOtroTurno`); un encime con las clases ya creadas no es error aquí: sale en `choque`.
 */
export async function vistaPreviaHorario(db: DbOrTx, e: Equipo, input: EntradaHorario, now: Date): Promise<VistaPrevia> {
  puede(e, 'horario.editar');
  const ven = await loQueVen(db, now);
  const v = await revisarEntrada(db, input, now, ven);
  const fechas = await fechasPorAplicar(db, v.desde, ven);
  let total: ResumenCambio = { mover: 0, coach: 0, cancelar: 0, crear: 0 };
  const seQuedan: VistaPrevia['seQuedan'] = [];
  const cerrados: string[] = [];
  let choque: string | null = null;
  for (const fecha of fechas) {
    const plan = await planDelDia(db, fecha, v.turno, nuevasDe(v), now);
    total = sumarResumen(total, resumirCambios(plan.cambios));
    if (dejaCerrada(plan)) cerrados.push(fecha);
    for (const c of plan.cambios) {
      if (c.tipo !== 'conAlumnas') continue;
      const cls = plan.delDia.find((x) => x.id === c.classId)!;
      seQuedan.push({ classId: c.classId, fecha, time: studioTime(cls.startsAt) });
    }
    if (!choque) choque = plan.choque;
  }
  seQuedan.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.time.localeCompare(b.time));
  const diasQueSeQuedan = await fechasQueSeQuedan(db, v.desde, ven);
  return { ...total, desde: v.desde, seQuedan, choque, soloSeGuarda: fechas.length === 0, cerrados, diasQueSeQuedan };
}

const enElTurno = (turno: Turno) => (turno === 'manana' ? 'en la mañana' : 'en la tarde');

/**
 * Guarda un turno desde una fecha que las alumnas aún no ven y lo aplica a las clases ya creadas que aún no ven
 * (decisiones 3 y 4, con la regla del usuario del 2026-12-08). Con la marca de lo que se vio (si cambió:
 * `CambioMientrasError` con el turno de ahora). Borra las versiones de ese turno con `desde ≥ desde`, crea la nueva
 * (siempre, aunque sea igual a la anterior: sus renglones son nuevos y ninguna clase los tiene) y la aplica
 * (`aplicarTurno`). Candados: `luma:horario` (antes de `revisarEntrada`: lo que revisa del otro turno no cambia mientras),
 * `candadoDeDias` (con él se lee lo que ven las alumnas y se revisa la fecha: «Abrir ya» no se cuela), los días,
 * las clases y las alumnas de todas las fechas ya creadas desde `desde` (también las que ya ven: `fechasCreadasDesde`),
 * todos antes de borrar versiones (borrar vacía el renglón de sus clases). La bitácora va en la misma transacción: si
 * falla, no se guarda nada. `diasQueSeQuedan`: los que se saltó porque las alumnas ya los ven (como en la vista previa).
 */
export async function guardarHorario(
  db: Db,
  e: Equipo,
  input: EntradaHorario & { marca: string },
  now: Date,
): Promise<{ turno: TurnoHorario; cambios: ResumenCambio; soloSeGuarda: boolean; diasQueSeQuedan: string[] }> {
  const actor = puede(e, 'horario.editar');
  const today = studioDate(now);
  try {
    return await inBookingTx(db, async (tx) => {
      // Un cambio de horario a la vez; el reloj también lo pide antes de crear fechas nuevas.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
      // Luego el de los días abiertos (regla de candados): con él, lo que ven las alumnas no cambia hasta guardar.
      await candadoDeDias(tx);
      const ven = await loQueVen(tx, now);
      const v = await revisarEntrada(tx, input, now, ven);
      const donde = { weekday: v.weekday, turno: v.turno };
      const antes = await versionesDe(tx, donde);
      const actual = turnoHorario(v.weekday, v.turno, antes, today);
      if (input.marca !== actual.marca) throw new CambioMientrasError(actual);
      const horas = horasDeLaRevisada(v);
      const enD = antes.filter((x) => x.desde <= v.desde).at(-1);
      if (!antes.some((x) => x.desde > v.desde) && marcaDe(enD?.horas ?? []) === marcaDe(horas)) throw new UserFacingError('Así ya está el horario desde esa fecha.');
      const fechas = await fechasPorAplicar(tx, v.desde, ven);
      const diasQueSeQuedan = await fechasQueSeQuedan(tx, v.desde, ven);
      // Todas, también las que ya ven: borrar versiones toca sus clases (revisión de calidad de la tarea 12, I2).
      await bloquearFechas(tx, await fechasCreadasDesde(tx, v.desde));
      await tx
        .delete(scheduleVersion)
        .where(and(eq(scheduleVersion.weekday, v.weekday), eq(scheduleVersion.turno, v.turno), gte(scheduleVersion.desde, v.desde)));
      const [nueva] = await tx
        .insert(scheduleVersion)
        .values({ weekday: v.weekday, turno: v.turno, desde: v.desde, createdBy: e.id, createdAt: now })
        .returning({ id: scheduleVersion.id });
      if (horas.length > 0) {
        await tx
          .insert(scheduleSlot)
          .values(horas.map((h) => ({ versionId: nueva.id, weekday: v.weekday, startTime: h.time, coachId: h.coachId, durationMinutes: h.durationMinutes })));
      }
      const cambios = await aplicarTurno(tx, actor, { weekday: v.weekday, turno: v.turno, desde: v.desde }, now, ven);
      const desde = `desde el ${dayLabelShort(v.desde).toLowerCase()}`;
      await logAudit(tx, {
        actorId: e.id,
        action: 'horario.guardar',
        entity: 'horario',
        entityId: `${v.weekday}-${v.turno}`,
        summary:
          v.horas.length > 0
            ? `Cambió el ${DIAS[v.weekday]} ${enElTurno(v.turno)} ${desde}: ${quienDaQue(v)}`
            : `Quitó las clases del ${DIAS[v.weekday]} ${enElTurno(v.turno)} ${desde}`,
      });
      return { turno: turnoHorario(v.weekday, v.turno, await versionesDe(tx, donde), today), cambios, soloSeGuarda: fechas.length === 0, diasQueSeQuedan };
    });
  } catch (err) {
    // Otra clase puesta en pie a esa hora a la vez (el índice de una clase en pie por hora), como en «Mover una clase».
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(YA_HAY_OTRA);
    throw err;
  }
}

/**
 * Cuántos días ven las alumnas (D-35; decisión 5 del plan de la 2b), de 1 a 60, con la marca de lo que se vio. Bajarlo no
 * cierra días ya abiertos: los que se dejarían de ver se anotan en `dia_abierto` sin `por` (y sin `lote`: el «Deshacer»
 * de una semana ya no los cierra). Subirlo no anota nada: el reloj crea las clases que falten. Se guarda en la fila de
 * las reglas de reservas con `guardarReglasTx` (el único que las escribe: la fila bloqueada, `version` + 1, las demás
 * reglas y lo que viene desde una fecha sin tocar). Igual que ahora: no cambia nada.
 */
export async function guardarAbreDias(
  db: Db,
  e: Equipo,
  input: { abreDias: number; marca: string },
  now: Date,
): Promise<{ abreDias: HorarioEquipo['abreDias']; anotados: string[] }> {
  puede(e, 'horario.editar');
  const n = input.abreDias;
  if (!Number.isInteger(n) || n < 1 || n > 60) throw new UserFacingError('Elige de 1 a 60 días.', 'abreDias');
  const today = studioDate(now);
  const vista = (valor: number) => ({ valor, hasta: addDays(today, valor), marca: marcaDe(valor) });
  return inBookingTx(db, async (tx) => {
    // Primero el candado de los días abiertos (va antes que cualquier candado de día y que la fila de las reglas), porque
    // bajar el número escribe en `dia_abierto`, igual que abrir días y su «Deshacer».
    await candadoDeDias(tx);
    // Primero si ya está así (quien lo dejó como lo quería no choca aunque su marca sea vieja), luego la marca.
    const g = await guardarReglasTx(tx, e.id, now, (actuales) => {
      if (n === actuales.abreDias) return null;
      if (input.marca !== marcaDe(actuales.abreDias)) throw new CambioMientrasError(vista(actuales.abreDias));
      return { abreDias: n };
    });
    const antes = g.antes.abreDias;
    if (!g.cambio) return { abreDias: vista(antes), anotados: [] };
    // Al bajar, los días que se dejarían de ver (de hoy + nuevo + 1 a hoy + anterior) se quedan abiertos (regla 5).
    const anotados: string[] = [];
    for (let d = n + 1; d <= antes; d++) anotados.push(addDays(today, d));
    if (anotados.length > 0) {
      await tx
        .insert(diaAbierto)
        .values(anotados.map((localDate) => ({ localDate, lote: null, por: null, createdAt: now })))
        .onConflictDoUpdate({ target: diaAbierto.localDate, set: { lote: null } });
    }
    await logAudit(tx, {
      actorId: e.id,
      action: 'horario.dias',
      entity: 'horario',
      entityId: 'abreDias',
      summary: `Cambió los días que ven las alumnas de ${antes} a ${n}`,
    });
    return { abreDias: vista(n), anotados };
  });
}
