import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, paymentHold, reformer, user, waitlistEntry } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { shownName } from '@/lib/audit';
import type { CancelOrigen } from '@/lib/booking/class-cancel';
import { armadoHasta, horarioDeAtencion } from '@/lib/booking/clase-extra';
import { ESPERA_ACTIVA, porQueNoSeCierra } from '@/lib/booking/clase-sola';
import type { ClassRow } from '@/lib/booking/core';
import { HOLDING, reservaCerrada } from '@/lib/booking/decide';
import { diasAbiertos, veLaAlumna } from '@/lib/booking/dias-abiertos';
import { horasPara } from '@/lib/booking/horario-version';
import { horasDeSiempre, huecosDelDia } from '@/lib/booking/huecos';
import { coachesQueYaNoDan } from '@/lib/booking/reabrir';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, isRealDate, studioDate, studioInstant, studioTime, weekdayOf } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { diaCerrado } from '@/lib/panel/clases/semana';
import type { PhotoStorage } from '@/lib/photos/storage';
import { SIN_PERMISO, acceso, termino, type Equipo } from './acceso';

/*
 * La semana de Clases como la ve el equipo (dibujo del bloque 1; plan de la 2b, tarea 8). Sin alumnas ni salud: de las
 * reservas solo se cuentan los lugares.
 */

export type ClaseDeLaSemana = {
  id: string;
  /** Hora de Cancún, "08:00" (la de ahora, si se movió). */
  time: string;
  durationMinutes: number;
  coach: CoachView;
  /** Lugares tomados (reservas en pie, tomadas o con falta). */
  ocupados: number;
  /**
   * Lugares apartados mientras una alumna paga en línea (H8; spec 3b §5): no son reservas, pero lo que se ve los cuenta como
   * tomados (`tomadosDeSemana`, panel/lugares.ts). Solo está si hay alguno.
   */
  enPago?: number;
  /**
   * Solo en una clase que ya terminó y no se canceló: cuántas de sus reservas tienen falta (marcada en la lista o ya
   * cerrada por el reloj). Las que llegaron son `ocupados - faltaron` (decisión 10 de la spec: las reservas menos las
   * faltas; «llegaron X de Y · N faltaron»). `null` si aún no termina o se canceló.
   */
  faltaron: number | null;
  /** Solo en una clase de hoy que ya terminó: cuántas de sus reservas siguen sin marcar (`sinLista`, panel/lugares.ts). Si no, 0. */
  sinMarcar?: number;
  /** Los reformers en uso, más los fuera de uso que alguien tiene en esta clase (como los lugares del día). */
  cupo: number;
  status: 'programada' | 'cancelada';
  terminada: boolean;
  /** Abierta por Gerencia en un hueco (tarea 6). */
  extra: boolean;
  /** Movida o con otra coach desde Clases: un horario nuevo no la toca (decisión 4). */
  ajustada: boolean;
  /**
   * Solo si se canceló: cómo (`clase` si fue sola o es de antes de guardarse el origen; `dia`, `manana` o `tarde` si fue
   * al cerrar; `horario` si la quitó un horario nuevo) y quién, por su nombre; `null` si fue el sistema o Soporte (en la
   * pantalla, «El estudio»). `sinCoach`: su coach ya no da clases, así que «Volver a abrir» no la abre (`reabrir`).
   */
  cancelada: { origen: CancelOrigen; por: string | null; sinCoach?: boolean } | null;
  /** Se abrió sola (crítica 1, F1) y su día sigue sin abrir: su renglón va en blanco. Como en `ClaseEquipo`. */
  abiertaSola: boolean;
  /** Abierta sola y sin reservas en pie ni espera activa: tocarla pregunta «¿Cerrar esta clase?». */
  cerrable: boolean;
};

export type DiaDeLaSemana = {
  fecha: string;
  /** Ya pasó (antes de hoy). */
  pasado: boolean;
  /** Las alumnas ya lo ven (su semana o abierto antes). */
  abierto: boolean;
  /** Si aún no lo ven: el día en que se abre solo («Se abre el …»). */
  abreEl: string | null;
  /**
   * Lo ven antes de su día: lo abrió alguien del equipo («Abrir ya») o el servidor lo dejó abierto al bajar `abreDias`
   * (`dia_abierto` sin `por`). La pantalla que ofrezca «Deshacer» o diga quién lo abrió necesitará `por` o `lote`.
   */
  abiertoAntes: boolean;
  /** Las clases que esta persona puede ver, por hora (también las canceladas). */
  clases: ClaseDeLaSemana[];
  /**
   * Solo con `clases.abrir` (si no, la llave no viene): las horas de siempre de ese día (si no trae, las de toda la
   * semana; lectura 3, bloque 6) en que no hay clase ni se encimaría una, y que aún se pueden reservar (después de ahora
   * más `cierraMinutos`, como lo pide `abrirClase`). Vacío si el día ya pasó o está más allá del último día armado.
   */
  huecos?: string[];
};

export type SemanaEquipo = {
  lunes: string;
  /** El último día que las alumnas ven solas: hoy + `abreDias` («Las alumnas ven hasta el …»). */
  vistaHasta: string;
  /**
   * De lunes a sábado; el domingo solo si tiene alguna clase (de cualquier coach, también cancelada), si el horario de
   * siempre de ese domingo trae horas o, para quien abre clases, si ese domingo el estudio atiende (decisión del usuario,
   * 2026-12-08: así puede abrir una clase suelta en domingo sin horario de siempre).
   */
  dias: DiaDeLaSemana[];
};

/**
 * La semana que empieza ese lunes. Pide ver clases («Ver todas las clases» o «Ver sus clases»); quien solo ve las suyas
 * recibe solo esas (`acceso().ver`). Los huecos, solo con `clases.abrir` y `clases.ver_todas`.
 */
export async function semanaParaEquipo(
  db: DbOrTx,
  e: Equipo,
  lunes: string,
  now: Date,
  opts: { storage?: Pick<PhotoStorage, 'url'> } = {},
): Promise<SemanaEquipo> {
  if (!e.permissions.has('clases.ver_todas') && !e.permissions.has('clases.ver_propias')) throw new UserFacingError(SIN_PERMISO);
  if (!isRealDate(lunes) || weekdayOf(lunes) !== 0) throw new UserFacingError('Revisa la semana.');
  const today = studioDate(now);
  const domingo = addDays(lunes, 6);
  const rules = await getBookingRules(db);
  const abiertos = await diasAbiertos(db, today);
  const vistaHasta = addDays(today, rules.abreDias);
  const filas = await db
    .select()
    .from(classSession)
    .where(and(gte(classSession.localDate, lunes), lte(classSession.localDate, domingo)))
    .orderBy(asc(classSession.startsAt));
  // Con «Ver todas las clases», como `puedeAbrir` (menor 7): sin él no podría abrir en el hueco.
  const conHuecos = e.permissions.has('clases.abrir') && e.permissions.has('clases.ver_todas');
  // El horario de atención ya no limita los huecos ni abrir una clase (D-50): solo decide si el domingo sale a quien abre
  // clases (decisión del usuario, 2026-12-08).
  const atencion = conHuecos ? await horarioDeAtencion(db) : null;
  const siempre = await horasPara(db, lunes, domingo);
  const conDomingo =
    filas.some((c) => c.localDate === domingo) ||
    (atencion !== null && atencion[weekdayOf(domingo)].length > 0) ||
    (siempre.get(domingo)?.length ?? 0) > 0;
  const fechas = Array.from({ length: conDomingo ? 7 : 6 }, (_, i) => addDays(lunes, i));
  const visibles = filas.filter((c) => acceso(e, c, now, rules).ver);
  const ids = visibles.map((c) => c.id);
  const coaches = new Map((await coachViews(db, visibles.map((c) => c.coachId), opts.storage)).map((c) => [c.id, c]));
  const reservas: { classId: string; reformerId: string; status: string; attendance: string | null }[] =
    ids.length > 0
      ? await db
          .select({ classId: booking.classId, reformerId: booking.reformerId, status: booking.status, attendance: booking.attendance })
          .from(booking)
          .where(and(inArray(booking.classId, ids), inArray(booking.status, HOLDING)))
      : [];
  const reservasDe = Map.groupBy(reservas, (r) => r.classId);
  // Los lugares apartados mientras pagan en línea: por su estado, como en `takenReformers` y en el día (`armar`, dia.ts).
  const pagando = Map.groupBy(
    ids.length > 0 ? await db.select({ classId: paymentHold.classId }).from(paymentHold).where(and(inArray(paymentHold.classId, ids), eq(paymentHold.status, 'apartado'))) : [],
    (p) => p.classId,
  );
  // F1: quién espera lugar en cada clase, para saber si la abierta sola se puede volver a cerrar.
  const conEspera = new Set(
    ids.length > 0
      ? (
          await db
            .selectDistinct({ classId: waitlistEntry.classId })
            .from(waitlistEntry)
            .where(and(inArray(waitlistEntry.classId, ids), inArray(waitlistEntry.status, ESPERA_ACTIVA)))
        ).map((r) => r.classId)
      : [],
  );
  const enUso = new Set((await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true))).map((r) => r.id));
  // Quién canceló, con el nombre como lo ve el estudio (`shownName`: el de Soporte no sale).
  const porIds = [...new Set(visibles.map((c) => c.cancelledBy).filter((id): id is string => id !== null))];
  const nombres = new Map(
    porIds.length > 0 ? (await db.select({ id: user.id, name: shownName }).from(user).where(inArray(user.id, porIds))).map((u) => [u.id, u.name]) : [],
  );
  const yaNoDan = await coachesQueYaNoDan(db, visibles.filter((c) => c.status === 'cancelada').map((c) => c.coachId));
  const minutos = conHuecos ? (await loadEstudio(db, now)).minutos : 0;
  // Lo que el reloj ya creó (`reservas.clases_hasta`, revisión del plan P1-I2): más allá, las horas de siempre aún no tienen
  // sus clases y no serían huecos de verdad. Sin nada creado (`null`), ningún día tiene huecos.
  const hasta = conHuecos ? await armadoHasta(db) : null;

  const clase = (c: ClassRow): ClaseDeLaSemana => {
    const suyas = reservasDe.get(c.id) ?? [];
    const coach = coaches.get(c.coachId);
    // La ficha no se borra (llave `restrict`; se quita con `removedAt`): si faltara, que el error diga cuál.
    if (!coach) throw new Error(`La clase ${c.id} apunta a una ficha de coach que no existe (${c.coachId}).`);
    const fueraDeUso = new Set(suyas.map((r) => r.reformerId).filter((id) => !enUso.has(id)));
    const abiertaSola = c.abiertaSolaAt !== null && !veLaAlumna(c.localDate, today, rules, abiertos);
    return {
      id: c.id,
      time: studioTime(c.startsAt),
      durationMinutes: c.durationMinutes,
      coach,
      ocupados: suyas.length,
      ...(pagando.has(c.id) ? { enPago: pagando.get(c.id)!.length } : {}),
      faltaron: c.status === 'programada' && termino(c, now) ? suyas.filter((r) => r.status === 'falta' || r.attendance === 'falta').length : null,
      sinMarcar: c.status === 'programada' && c.localDate === today && termino(c, now) ? suyas.filter((r) => r.attendance === null).length : 0,
      cupo: enUso.size + fueraDeUso.size,
      status: c.status as ClaseDeLaSemana['status'],
      terminada: termino(c, now),
      extra: c.extra,
      ajustada: c.ajustadaAt !== null,
      cancelada:
        c.status === 'cancelada'
          ? { origen: c.cancelOrigen ?? 'clase', por: c.cancelledBy ? (nombres.get(c.cancelledBy) ?? null) : null, ...(yaNoDan.has(c.coachId) ? { sinCoach: true } : {}) }
          : null,
      abiertaSola,
      cerrable: abiertaSola && porQueNoSeCierra(c, { now, diaVisible: false, reservasEnPie: suyas.length, enEspera: conEspera.has(c.id) ? 1 : 0 }) === null,
    };
  };

  const dias = fechas.map((fecha): DiaDeLaSemana => {
    const pasado = fecha < today;
    const abierto = !pasado && veLaAlumna(fecha, today, rules, abiertos);
    const dia: DiaDeLaSemana = {
      fecha,
      pasado,
      abierto,
      abreEl: pasado || abierto ? null : addDays(fecha, -rules.abreDias),
      abiertoAntes: !pasado && fecha > vistaHasta && abiertos.has(fecha),
      clases: visibles.filter((c) => c.localDate === fecha).map(clase),
    };
    if (conHuecos) {
      // Un solo salón: las clases en pie de todas las coaches ocupan su hora, aunque esta persona no las vea. Solo se miran
      // las de ese día: las horas para abrir van de 6:00 AM a 9:00 PM, así que una de la víspera no las alcanza.
      const enPie = filas.filter((c) => c.localDate === fecha && c.status === 'programada');
      dia.huecos =
        pasado || hasta === null || fecha > hasta
          ? []
          : huecosDelDia(horasDeSiempre(siempre, fecha), enPie, fecha, minutos).filter((t) => !reservaCerrada(studioInstant(fecha, t), now, rules));
    }
    return dia;
  });
  return { lunes, vistaHasta, dias };
}

/**
 * Los días de la semana de `dia` (de lunes a domingo) que están cerrados enteros, sin ninguna en pie: los que su pantalla del
 * día enseña como «El … el estudio está cerrado» (`diaCerrado`, como la semana). Para los siete días de computadora: a un día
 * cerrado no se le dice «Sin abrir» (crítica 1, decisión 1 del plan; dibujo `c1est`, c1-a.js:25). Quien ve solo las suyas
 * cuenta solo las suyas, como en su día. `dia`, ya revisado (la acción lo hace).
 */
export async function diasCerradosDeLaSemana(db: DbOrTx, e: Equipo, dia: string, now: Date): Promise<string[]> {
  if (!e.permissions.has('clases.ver_todas') && !e.permissions.has('clases.ver_propias')) throw new UserFacingError(SIN_PERMISO);
  const lunes = addDays(dia, -weekdayOf(dia));
  const rules = await getBookingRules(db);
  const filas = await db
    .select()
    .from(classSession)
    .where(and(gte(classSession.localDate, lunes), lte(classSession.localDate, addDays(lunes, 6))))
    .orderBy(asc(classSession.startsAt));
  // Sin ninguna en pie, quién canceló y si su coach ya no da clases no cambian lo que está cerrado (`turnosCerrados`).
  const porDia = Map.groupBy(
    filas.filter((c) => acceso(e, c, now, rules).ver),
    (c) => c.localDate,
  );
  return [...porDia]
    .filter(([fecha, clases]) =>
      diaCerrado(
        {
          fecha,
          clases: clases.map((c) => ({
            time: studioTime(c.startsAt),
            durationMinutes: c.durationMinutes,
            status: c.status as ClaseDeLaSemana['status'],
            cancelada: c.status === 'cancelada' ? { origen: c.cancelOrigen ?? 'clase', por: null } : null,
          })),
        },
        now,
      ),
    )
    .map(([fecha]) => fecha)
    .sort();
}
