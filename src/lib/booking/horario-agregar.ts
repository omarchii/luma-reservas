import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { classSession, scheduleSlot, scheduleVersion } from '@/db/schema';
import { MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import { loadEstudio } from '@/lib/alumna/estudio';
import { duracionDe, revisarOtroTurno, turnoHorario, versionesDe, type HoraDelTurno, type VersionDelTurno } from '@/lib/equipo/horario';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { minutesOf } from '@/lib/settings/hours';
import { YA_SE_DESHIZO, candadoDeDias } from './abrir-dias';
import { UNA_POR_HORA, YA_HAY_OTRA } from './class-move';
import { abrirClaseEnTx, alguienAbrio, armadoHasta, aunSinClases, coachQueDa, quitarClaseEnTx, revisarAbrir, revisarQueCabe, sinAlumnas } from './clase-extra';
import { actorId, assertStudio, inBookingTx, pgConstraint, type StudioActor } from './core';
import { veLaAlumna } from './dias-abiertos';
import { aplicarTurno, bloquearFechas, fechasCreadasDesde, fechasPorAplicar, loQueVen, planDelDia, type HoraNueva, type LoQueVen } from './horario-cambio';
import { addDays, studioInstant, weekdayOf } from './time';
import { MAX_COACHES_TURNO, SON_CUATRO, turnoDe, type Turno } from './turno';

/*
 * «Todos los lunes» al agregar una clase desde Clases (crítica 1, F2; spec 2026-12-15 §5). La hora, con su coach, entra al
 * horario de siempre de ese día y turno desde la primera fecha de ese día que las alumnas aún no ven, en la versión vigente
 * y en cada versión posterior, sin borrar ningún cambio ya programado. La fecha elegida, si ya la ven, lleva una clase extra
 * (`abrirClaseEnTx`); si es la fecha «desde», la clase la crea el horario al aplicarse (`aplicarTurno`). Candados: los de
 * guardar el horario (`luma:horario`, `candadoDeDias` y `bloquearFechas`, que también toma el día de la extra) y, para la
 * extra, el de su día (ya tomado). Lo usa el panel por `src/lib/equipo/agregar-horario.ts`.
 */

/**
 * Si la hora se encima en una versión de después de ese turno, no se guarda nada (aprobado con la spec el 2026-12-15). Con la
 * vigente, el error de siempre, «A esa hora ya hay otra clase.» (decisión 4 al juntar el plan).
 */
export const YA_CAMBIA = 'Ese turno ya cambia más adelante: agrégala desde Ajustes.';

export type EntradaAgregar = { date: string; time: string; coachId: string; durationMinutes?: number };

/**
 * El vale de «Deshacer»: lo que escribió `agregarAlHorario`. `version`: la que creó en `desde` (`null`: ya había una ahí y
 * solo le sumó la hora). `slots`: los renglones de esa hora, uno por versión tocada. `extra`: la clase extra de la fecha
 * elegida. `marca`: la del turno ya con la hora (la de `turnoHorario`). `deshacerAgregarAlHorario` lo revisa contra la base.
 */
export type DeshacerAgregar = { weekday: number; turno: Turno; time: string; desde: string; version: string | null; slots: string[]; extra: string | null; marca: string };

/** `classId`: la clase de la fecha elegida (`null` si ese turno está cerrado ese día). `choques`: las fechas que se quedan como están. */
export type Agregado = { desde: string; classId: string | null; choques: string[]; deshacer: DeshacerAgregar };

/** Lo que la hoja dice antes de guardar: las fechas que se quedan como están y, si lo hay, el encime que no deja guardar. */
export type ChoquesAgregar = { desde: string; choques: string[]; impide: string | null };

/** Lo que recibe la bitácora del panel. */
export type HechoAgregar = { weekday: number; turno: Turno; time: string; desde: string; coach: { id: string; name: string } };

/** La primera fecha de ese día de la semana, contando desde `date`, que las alumnas aún no ven (la regla de `revisarDesde`). */
export function primeraSinVer(date: string, ven: LoQueVen): string {
  let f = date;
  // Termina: lo que ven llega a hoy + `abreDias` (60 a lo más) y los días abiertos antes son pocos.
  while (veLaAlumna(f, ven.today, ven.rules, ven.abiertos)) f = addDays(f, 7);
  return f;
}

type Plan = {
  weekday: number;
  turno: Turno;
  desde: string;
  /** La versión que vale en `desde` (`null`: ese turno nunca tuvo horario) y las de después, que también reciben la hora. */
  vigente: VersionDelTurno | null;
  posteriores: VersionDelTurno[];
  durationMinutes: number;
  coach: { id: string; name: string };
  /** Las fechas ya creadas desde `desde` que las alumnas aún no ven: a esas se les aplica el horario. */
  porAplicar: string[];
};

/** Las horas que valen en `fecha` (una de `desde` en adelante), antes de sumar la nueva. */
const horasEn = (p: Plan, fecha: string): HoraDelTurno[] => [...(p.vigente ? [p.vigente] : []), ...p.posteriores].filter((v) => v.desde <= fecha).at(-1)?.horas ?? [];

/**
 * Lo que se revisa antes de escribir (lo mismo para la vista previa y para guardar). La duración: la que se pida, la del
 * turno vigente o la más común. Si la fecha elegida ya no tiene esa hora libre, «Alguien acaba de agregar…». Si en alguna
 * versión de después la hora se encima o el turno se cierra (sin horas), `YA_CAMBIA` (con la vigente, `YA_HAY_OTRA`); si alguna quedaría con una quinta coach, `SON_CUATRO`; si se encima con el otro
 * turno, lo dice `revisarOtroTurno`.
 */
async function planAgregar(db: DbOrTx, input: EntradaAgregar, now: Date, ven: LoQueVen): Promise<Plan> {
  const inicio = revisarAbrir(input, now);
  const hasta = await armadoHasta(db);
  if (hasta === null || input.date > hasta) throw new UserFacingError(aunSinClases(hasta));
  const weekday = weekdayOf(input.date);
  const turno = turnoDe(input.time);
  const desde = primeraSinVer(input.date, ven);
  const versiones = await versionesDe(db, { weekday, turno });
  const vigente = versiones.filter((v) => v.desde <= desde).at(-1) ?? null;
  const posteriores = versiones.filter((v) => v.desde > desde);
  const comun = (await loadEstudio(db, now)).minutos;
  const durationMinutes = input.durationMinutes ?? duracionDe(vigente?.horas ?? []) ?? comun;
  const coach = await coachQueDa(db, input.coachId);
  await revisarQueCabe(db, inicio, durationMinutes, comun, input.time);
  const [ini, fin] = [minutesOf(input.time), minutesOf(input.time) + durationMinutes];
  const seEncimaEn = (horas: HoraDelTurno[]) => horas.some((h) => minutesOf(h.time) < fin && ini < minutesOf(h.time) + h.durationMinutes);
  // Con la versión vigente, el error de siempre; con una de después, `YA_CAMBIA` (decisión 4 al juntar el plan). Sin campo:
  // la hora no se tacha, esta semana sí puede tenerla.
  if (seEncimaEn(vigente?.horas ?? [])) throw new UserFacingError(YA_HAY_OTRA);
  // Una versión de después sin horas cierra el turno: no se reabre desde aquí (decisión del usuario del 2026-12-15).
  if (posteriores.some((v) => v.horas.length === 0 || seEncimaEn(v.horas))) throw new UserFacingError(YA_CAMBIA);
  for (const horas of [vigente?.horas ?? [], ...posteriores.map((v) => v.horas)]) {
    if (new Set([...horas.map((h) => h.coachId), coach.id]).size > MAX_COACHES_TURNO) throw new UserFacingError(SON_CUATRO);
  }
  await revisarOtroTurno(db, weekday, turno, desde, [input.time], durationMinutes);
  return { weekday, turno, desde, vigente, posteriores, durationMinutes, coach, porAplicar: await fechasPorAplicar(db, desde, ven) };
}

/**
 * De esas fechas, las que ya tienen algo a esa hora que ocupa su lugar: una clase en pie o una cancelada a mano (lo hecho a
 * mano no se toca y ocupa su hora, como en `compararTurno`). Las canceladas por un horario anterior no cuentan.
 */
async function conClaseAEsaHora(db: DbOrTx, fechas: string[], time: string): Promise<string[]> {
  if (fechas.length === 0) return [];
  const rows = await db
    .select({ localDate: classSession.localDate, status: classSession.status, cancelOrigen: classSession.cancelOrigen })
    .from(classSession)
    .where(inArray(classSession.startsAt, fechas.map((f) => studioInstant(f, time))));
  return [...new Set(rows.filter((c) => !(c.status === 'cancelada' && c.cancelOrigen === 'horario')).map((c) => c.localDate))].sort();
}

const choquesDe = (p: Plan, date: string, ocupadas: string[]) => p.porAplicar.filter((f) => f !== date && ocupadas.includes(f));

/** La clase en pie de esa fecha y hora, si hay. */
async function enPie(db: DbOrTx, fecha: string, time: string): Promise<string | null> {
  const [c] = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(and(eq(classSession.startsAt, studioInstant(fecha, time)), eq(classSession.status, 'programada')));
  return c?.id ?? null;
}

/**
 * Lo que la hoja dice antes de guardar, con las mismas revisiones que `agregarAlHorario` y sin candados: las fechas que se
 * quedan como están y el encime que no dejaría guardar (el `choque` de `planDelDia`, con la hora nueva en la versión de cada
 * fecha). Si una revisión falla, el error (la hoja lo enseña en su lugar).
 */
export async function choquesAgregarAlHorario(db: DbOrTx, actor: StudioActor, input: EntradaAgregar, now: Date): Promise<ChoquesAgregar> {
  assertStudio(actor, 'No encontramos ese día.');
  const ven = await loQueVen(db, now);
  const p = await planAgregar(db, input, now, ven);
  const ocupadas = await conClaseAEsaHora(db, [input.date, ...p.porAplicar], input.time);
  let impide: string | null = null;
  for (const f of p.porAplicar) {
    const nuevas: HoraNueva[] = [...horasEn(p, f), { time: input.time, coachId: p.coach.id, durationMinutes: p.durationMinutes }].map((h) => ({ slotId: null, ...h }));
    impide = (await planDelDia(db, f, p.turno, nuevas, now)).choque;
    if (impide) break;
  }
  return { desde: p.desde, choques: choquesDe(p, input.date, ocupadas), impide };
}

/**
 * «Todos los lunes»: suma la hora al horario de siempre desde `desde` (en la versión que empieza ahí, que se crea igual a la
 * vigente si no hay, y en cada una de después) y la aplica a las fechas ya creadas que las alumnas aún no ven. Las que ya
 * tienen una clase a esa hora se quedan como están (`choques`). La fecha elegida lleva su clase extra si ya la ven, o si en
 * `desde` su hora la ocupa algo hecho a mano. Todo en una transacción: si algo falla (también el encime de un día, con el
 * `choque` de `planDelDia`), no se guarda nada. `alGuardar` corre al final, en la misma transacción: ahí el panel escribe la
 * bitácora. Devuelve el vale de «Deshacer».
 */
export async function agregarAlHorario(
  db: Db,
  actor: StudioActor,
  input: EntradaAgregar,
  now: Date,
  alGuardar?: (tx: Tx, hecho: HechoAgregar) => Promise<void>,
): Promise<Agregado> {
  assertStudio(actor, 'No encontramos ese día.');
  revisarAbrir(input, now);
  try {
    return await inBookingTx(db, async (tx) => {
      // Los candados de guardar el horario, en su orden: un cambio de horario a la vez, luego lo que ven las alumnas.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
      await candadoDeDias(tx);
      const ven = await loQueVen(tx, now);
      const p = await planAgregar(tx, input, now, ven);
      // Luego los días, en orden (la fecha elegida y todas las ya creadas desde `desde`, como guardar), sus clases y sus alumnas.
      await bloquearFechas(tx, [input.date, ...(await fechasCreadasDesde(tx, p.desde))]);
      const ocupadas = await conClaseAEsaHora(tx, [input.date, ...p.porAplicar], input.time);
      // La versión que empieza en `desde`: la que ya empieza ahí o una nueva, igual a la vigente (con renglones nuevos).
      const yaEmpieza = p.vigente?.desde === p.desde ? p.vigente : null;
      let version: string | null = null;
      if (!yaEmpieza) {
        const [nueva] = await tx
          .insert(scheduleVersion)
          .values({ weekday: p.weekday, turno: p.turno, desde: p.desde, createdBy: actorId(actor), createdAt: now })
          .returning({ id: scheduleVersion.id });
        version = nueva.id;
        const copia = p.vigente?.horas ?? [];
        if (copia.length > 0) {
          await tx
            .insert(scheduleSlot)
            .values(copia.map((h) => ({ versionId: nueva.id, weekday: p.weekday, startTime: h.time, coachId: h.coachId, durationMinutes: h.durationMinutes })));
        }
      }
      const enDesde = yaEmpieza ? yaEmpieza.id : version!;
      // La hora, en esa y en cada versión de después: no se borra ningún cambio ya programado.
      const slots = await tx
        .insert(scheduleSlot)
        .values([enDesde, ...p.posteriores.map((v) => v.id)].map((versionId) => ({ versionId, weekday: p.weekday, startTime: input.time, coachId: p.coach.id, durationMinutes: p.durationMinutes })))
        .returning({ id: scheduleSlot.id });
      const extra = input.date !== p.desde || ocupadas.includes(input.date) ? await abrirClaseEnTx(tx, actor, { ...input, durationMinutes: p.durationMinutes }, now) : null;
      await aplicarTurno(tx, actor, { weekday: p.weekday, turno: p.turno, desde: p.desde }, now, ven);
      const classId = extra?.id ?? (await enPie(tx, input.date, input.time));
      const marca = turnoHorario(p.weekday, p.turno, await versionesDe(tx, { weekday: p.weekday, turno: p.turno }), ven.today).marca;
      await alGuardar?.(tx, { weekday: p.weekday, turno: p.turno, time: input.time, desde: p.desde, coach: p.coach });
      return {
        desde: p.desde,
        classId,
        choques: choquesDe(p, input.date, ocupadas),
        deshacer: { weekday: p.weekday, turno: p.turno, time: input.time, desde: p.desde, version, slots: slots.map((s) => s.id), extra: extra?.id ?? null, marca },
      };
    });
  } catch (err) {
    // Otra clase a esa misma hora a la vez (otra persona, el reloj): el índice de una por hora la frena.
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(alguienAbrio(input.time), 'time');
    throw err;
  }
}

/**
 * «Deshacer» de «Todos los lunes»: quita esa hora de ese turno desde `desde`, como si nunca se hubiera agregado, y lo vuelve
 * a aplicar con la lógica de guardar el horario (`aplicarTurno`). Con los candados de guardar, revisa el vale contra la base:
 * sin ninguno de sus renglones, «Eso ya se deshizo.»; si el turno ya no está como lo dejó «agregar» (otra marca) o el vale no
 * cuadra con lo que hay, «Alguien cambió esto mientras lo veías.». Las clases que nacieron del agregado (las de esos renglones
 * y la extra) se quitan con la regla de `deshacerClaseExtra`: si alguna tiene una reserva o alguien en espera, no se deshace nada; si se abrió
 * sola (ya la ven), no se deshace nada. Una del horario que ya estaba cancelada (a mano o por un cierre) se queda con su historia, sin renglón.
 */
export async function deshacerAgregarAlHorario(
  db: Db,
  actor: StudioActor,
  input: DeshacerAgregar,
  now: Date,
  alGuardar?: (tx: Tx) => Promise<void>,
): Promise<{ desde: string }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (input.slots.length === 0) throw new UserFacingError(YA_SE_DESHIZO);
  return inBookingTx(db, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
    await candadoDeDias(tx);
    const ven = await loQueVen(tx, now);
    const renglones = await tx
      .select({ id: scheduleSlot.id, versionId: scheduleSlot.versionId, startTime: scheduleSlot.startTime })
      .from(scheduleSlot)
      .where(inArray(scheduleSlot.id, input.slots));
    if (renglones.length === 0) throw new UserFacingError(YA_SE_DESHIZO);
    const versiones = await versionesDe(tx, { weekday: input.weekday, turno: input.turno });
    if (turnoHorario(input.weekday, input.turno, versiones, ven.today).marca !== input.marca) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    // El vale cuadra con lo que dejó «agregar»: un renglón de esa hora en cada versión desde `desde` (la primera empieza ahí) y,
    // si creó la de `desde`, esa es la de antes con la hora. Si no, no se toca nada.
    const tocadas = versiones.filter((v) => v.desde >= input.desde);
    const previa = versiones.filter((v) => v.desde < input.desde).at(-1);
    const deTocadas = new Set(tocadas.map((v) => v.id));
    const cuadra =
      renglones.length === input.slots.length &&
      new Set(renglones.map((r) => r.versionId)).size === tocadas.length &&
      renglones.every((r) => r.startTime === input.time && deTocadas.has(r.versionId)) &&
      tocadas[0]?.desde === input.desde &&
      (input.version === null ||
        (tocadas[0].id === input.version && marcaDe(previa?.horas ?? []) === marcaDe(tocadas[0].horas.filter((h) => h.time !== input.time))));
    if (!cuadra) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    // La extra del vale es la que creó «agregar»: extra, de ese día de la semana, a esa hora y no después de `desde` (la fecha
    // elegida, que las alumnas ya ven, o `desde` si a esa hora había algo hecho a mano). Otra extra no pasa por ella.
    const esLaExtra = (c: { localDate: string; startsAt: Date; extra: boolean }) =>
      c.extra && weekdayOf(c.localDate) === input.weekday && c.localDate <= input.desde && c.startsAt.getTime() === studioInstant(c.localDate, input.time).getTime();
    const [deLaExtra] = input.extra
      ? await tx.select({ localDate: classSession.localDate, startsAt: classSession.startsAt, extra: classSession.extra }).from(classSession).where(eq(classSession.id, input.extra))
      : [];
    if (input.extra && !(deLaExtra && esLaExtra(deLaExtra))) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    // Los candados de guardar: los días (el de la extra y todos los ya creados desde `desde`), sus clases y sus alumnas.
    const bloqueadas = [...(deLaExtra ? [deLaExtra.localDate] : []), ...(await fechasCreadasDesde(tx, input.desde))];
    await bloquearFechas(tx, bloqueadas);
    // Se vuelven a leer ya con los candados y bloqueadas (como `lockClass`). Si alguna se movió a un día que no se bloqueó
    // (entre la lectura de arriba y el candado de su día), no se toca nada.
    const nacidas = await tx
      .select()
      .from(classSession)
      .where(input.extra ? or(inArray(classSession.slotId, input.slots), eq(classSession.id, input.extra)) : inArray(classSession.slotId, input.slots))
      .orderBy(asc(classSession.id))
      .for('update');
    const extra = input.extra ? nacidas.find((c) => c.id === input.extra) : undefined;
    if (input.extra && !(extra && esLaExtra(extra))) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    if (nacidas.some((c) => !bloqueadas.includes(c.localDate))) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    // La extra siempre; las del horario, las que siguen en pie (una cancelada a mano o por un cierre se queda con su historia).
    const aQuitar = nacidas.filter((c) => c.id === input.extra || c.status === 'programada');
    // En el orden de `deshacerClaseExtra`: cancelada, empezó, y luego reserva y espera.
    if (extra && extra.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    if (aQuitar.some((c) => now.getTime() >= c.startsAt.getTime())) throw new UserFacingError('Esta clase ya empezó.');
    // Si alguna ya tiene una reserva o alguien en espera, no se deshace nada (la regla de `deshacerClaseExtra`).
    await sinAlumnas(tx, nacidas.map((c) => c.id));
    // Una abierta sola (crítica 1, F1) cuenta como «con alumnas», como en `planDelDia`: ya la ven, así que va a pasar. Se
    // queda en pie y no se deshace nada, con «Alguien cambió esto mientras lo veías.» (alguien la cambió: la abrió).
    if (aQuitar.some((c) => c.abiertaSolaAt !== null)) throw new UserFacingError(MIENTRAS_LO_VEIAS);
    for (const c of aQuitar) await quitarClaseEnTx(tx, actor, c, now);
    if (input.version) {
      // Las clases ya creadas de las otras horas vuelven al renglón de la versión de antes (misma hora, coach y duración): así
      // las que las alumnas ya ven tampoco se quedan sin renglón.
      if (previa) {
        const deAntes = await tx
          .select({ id: scheduleSlot.id, startTime: scheduleSlot.startTime })
          .from(scheduleSlot)
          .where(and(eq(scheduleSlot.versionId, previa.id), eq(scheduleSlot.active, true)));
        const deLaNueva = await tx.select({ id: scheduleSlot.id, startTime: scheduleSlot.startTime }).from(scheduleSlot).where(eq(scheduleSlot.versionId, input.version));
        for (const n of deLaNueva) {
          const a = deAntes.find((x) => x.startTime === n.startTime);
          if (a) await tx.update(classSession).set({ slotId: a.id }).where(eq(classSession.slotId, n.id));
        }
      }
      await tx.delete(scheduleVersion).where(eq(scheduleVersion.id, input.version));
    }
    await tx.delete(scheduleSlot).where(inArray(scheduleSlot.id, input.slots));
    await aplicarTurno(tx, actor, { weekday: input.weekday, turno: input.turno, desde: input.desde }, now, ven);
    await alGuardar?.(tx);
    return { desde: input.desde };
  });
}
