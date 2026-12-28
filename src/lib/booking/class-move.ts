import { and, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, teamMember, waitlistEntry } from '@/db/schema';
import { VERSION_DATOS } from '@/lib/avisos/datos';
import { apartadosDeClase, cerrarLugarTx } from '@/lib/compra/lugar';
import { avisarCoach } from '@/lib/equipo/avisos-coach';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { coachShortName } from './coach-name';
import { SIN_MARCA, actorId, assertStudio, claseDelAviso, classLabel, inBookingTx, lockClass, notifyStudent, pgConstraint, reformerNumber, type ClassRow, type StudioActor } from './core';
import { reservaCerrada } from './decide';
import { notices } from './notices';
import { expireDueOffers } from './offers';
import { getBookingRules, type BookingRules } from './rules';
import { addDays, studioInstant, studioTime } from './time';

export const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const YA_HAY_OTRA = 'A esa hora ya hay otra clase.';
/**
 * «A esa hora ya no se puede reservar: las reservas cierran 60 minutos antes de la clase.» Una clase abierta o movida dentro
 * de `cierraMinutos` quedaría cerrada para todas, también para el equipo (`reservaCerrada`; decisión del usuario,
 * 2026-12-08, y para mover, 2026-12-11). Lo usan «Agregar una clase» (`clase-extra.ts`) y «Mover la clase».
 */
export const yaNoSeReserva = (rules: Pick<BookingRules, 'cierraMinutos'>) =>
  `A esa hora ya no se puede reservar: las reservas cierran ${rules.cierraMinutos} ${rules.cierraMinutos === 1 ? 'minuto' : 'minutos'} antes de la clase.`;
/** Un solo salón: no hay dos clases en pie a la misma hora (`class_session_start_idx`). */
export const UNA_POR_HORA = 'class_session_start_idx';
const MIN = 60_000;

/**
 * El candado de un día (`pg_advisory_xact_lock`). Lo que crea, mueve o vuelve a poner en pie clases de ese día (mover,
 * abrir una clase, volver a abrir, el horario de siempre, el «Deshacer» de la semana) va uno detrás del otro: cada uno
 * busca choques sin ver lo que el otro no ha guardado. Va antes que cualquier fila y, si son varios días, en orden de
 * fecha. La llave es la de siempre de «Mover una clase».
 */
export async function candadoDelDia(tx: Tx, date: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`luma:clases.mover:${date}`}))`);
}

/**
 * Si alguna clase en pie se encima con [inicio, fin) (un solo salón), sin contar `menos`; con `coachId`, solo las de esa
 * coach. Lo usan mover, cambiar la coach, abrir una clase y volver a abrir.
 */
export async function seEncima(db: DbOrTx, inicio: Date, fin: Date, opts: { menos?: string; coachId?: string } = {}): Promise<boolean> {
  const [choca] = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(
      and(
        eq(classSession.status, 'programada'),
        opts.menos ? ne(classSession.id, opts.menos) : undefined,
        opts.coachId ? eq(classSession.coachId, opts.coachId) : undefined,
        sql`${classSession.startsAt} < ${fin.toISOString()}::timestamptz`,
        sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${inicio.toISOString()}::timestamptz`,
      ),
    )
    .limit(1);
  return choca !== undefined;
}

/**
 * Mover una clase a otra hora del mismo día (2026-11-25, punto 2; decisión 4): las reservas se quedan, cada alumna recibe
 * aviso y puede cancelar sin costo aunque falten menos de las horas de cancelar (`movidaDespues`). Del mismo día para no
 * tocar el tope del Ilimitado, las pausas ni la vigencia. La fila de espera también se entera, y una oferta en pie no
 * dura más allá del nuevo cierre (decisión 15). Si la coach ya había pasado lista (se abre antes de empezar), se borra:
 * una falta marcada a la hora vieja no cuenta para la nueva.
 * `alGuardar` corre al final, en la misma transacción, con la clase bloqueada tal como estaba antes de moverla (su hora
 * «de antes»): ahí el panel escribe la bitácora. Si falla, no se mueve nada.
 * Dos movimientos del mismo día van uno detrás del otro (casos de Fable del panel, 10): antes del candado de la clase se
 * toma el del día (`candadoDelDia`), siempre antes que cualquier fila, así que no cambia el orden clase → alumnas →
 * reservas ni se cruza con `cancelClass` (que no lo pide); `closeDay` y `reabrir` también toman el del día, igual antes
 * que cualquier fila. Si otra cosa crea una clase a esa misma hora a la
 * vez, el índice de una clase por hora lo frena y se dice igual: «A esa hora ya hay otra clase.».
 * Desde Clases es un ajuste a mano (`manual: true`): la clase queda `ajustada_at` y un horario de siempre nuevo ya no la
 * toca (plan de la 2b, decisión 4).
 */
export async function moveClass(
  db: Db,
  actor: StudioActor,
  input: { classId: string; time: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ notified: number }> {
  assertStudio(actor, 'No encontramos esa clase.');
  if (!HORA.test(input.time)) throw new UserFacingError('Revisa la hora.');
  try {
    return await inBookingTx(db, async (tx) => {
      // El día de la clase se lee sin candado (mover no lo cambia) para tomar el candado del día antes que el de la clase.
      const [dia] = isUuid(input.classId) ? await tx.select({ localDate: classSession.localDate }).from(classSession).where(eq(classSession.id, input.classId)) : [];
      if (dia) await candadoDelDia(tx, dia.localDate);
      const cls = await lockClass(tx, input.classId);
      const { notified } = await moveClassInTx(tx, actor, cls, input.time, now, { manual: true });
      await alGuardar?.(tx, cls);
      return { notified };
    });
  } catch (err) {
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(YA_HAY_OTRA);
    throw err;
  }
}

/**
 * El cuerpo de «Mover una clase», con el candado del día (`candadoDelDia`) y la clase ya bloqueada (`lockClass`): revisa
 * todo con la clase bloqueada. Lo usan `moveClass` (desde Clases, `manual: true`) y el horario de siempre al aplicarse a
 * las clases ya creadas (`manual: false`, plan de la 2b, decisión 4: se mueve con sus reservas y su aviso, sin marcarla
 * ajustada). Quien llama traduce el choque con el índice de una clase por hora (`UNA_POR_HORA`). Devuelve la clase ya
 * movida, para seguir con ella en la misma transacción.
 */
export async function moveClassInTx(
  tx: Tx,
  actor: StudioActor,
  cls: ClassRow,
  time: string,
  now: Date,
  opts: { manual: boolean; avisar?: boolean },
): Promise<{ notified: number; cls: ClassRow }> {
  assertStudio(actor, 'No encontramos esa clase.');
  if (!HORA.test(time)) throw new UserFacingError('Revisa la hora.');
  if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
  if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
  const to = studioInstant(cls.localDate, time);
  if (to.getTime() === cls.startsAt.getTime()) throw new UserFacingError('Elige una hora distinta.');
  if (to.getTime() <= now.getTime()) throw new UserFacingError('Esa hora ya pasó.');
  const rules = await getBookingRules(tx);
  // A mano, solo a una hora que aún se reserva, como «Agregar una clase» (bloque 8, duda 1 del usuario, 2026-12-11). El
  // horario de siempre sí puede dejarla ahí: abajo, la fila de espera vuelve a esperar.
  if (opts.manual && reservaCerrada(to, now, rules)) throw new UserFacingError(yaNoSeReserva(rules));
  const fin = new Date(to.getTime() + cls.durationMinutes * MIN);
  // Del mismo día (decisión 4): también tiene que terminar ese día, antes de la medianoche de Cancún.
  if (fin.getTime() > studioInstant(addDays(cls.localDate, 1), '00:00').getTime()) throw new UserFacingError('A esa hora la clase terminaría al día siguiente. Elige una más temprano.');
  if (await seEncima(tx, to, fin, { menos: cls.id })) throw new UserFacingError(YA_HAY_OTRA);
  // Antes de tocar las ofertas, se vencen las que ya vencieron con la hora de antes (como lo haría el reloj).
  await expireDueOffers(tx, cls, rules, now);
  // `moved_from` es la hora de origen (la primera, si se mueve otra vez); `moved_at`, cuándo se movió. Si regresa a su
  // hora de origen, `moved_from` se vacía (el panel ya no dice «antes a las …»; casos de Fable del panel, 14), pero
  // `moved_at` se queda: el aviso de este movimiento sale y quien tenía lugar conserva el cancelar sin costo.
  const origen = cls.movedFrom ?? cls.startsAt;
  const [movida] = await tx
    .update(classSession)
    .set({ startsAt: to, movedAt: now, movedFrom: origen.getTime() === to.getTime() ? null : origen, ...(opts.manual ? { ajustadaAt: now } : {}) })
    .where(eq(classSession.id, cls.id))
    .returning();
  // Los lugares apartados mientras pagaban se sueltan, sin ofrecer: ella eligió la hora de antes y nunca queda reservada a
  // una que no aceptó (spec 3b §5.7). Los lugares libres los ofrece el reloj, como siempre.
  for (const h of await apartadosDeClase(tx, cls.id)) await cerrarLugarTx(tx, h.id, { status: 'soltado', reason: 'clase_movida', ofrecer: false }, now);
  // La lista ya marcada (desde `listaAbreMinutos` antes de la hora vieja) se borra: se vuelve a pasar a la hora nueva.
  await tx
    .update(booking)
    .set({ ...SIN_MARCA, updatedAt: now })
    .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada'), isNotNull(booking.attendance)));
  const ofrecidas = and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'ofrecida'));
  const cierre = new Date(to.getTime() - rules.cierraMinutos * MIN);
  if (cierre.getTime() <= now.getTime()) {
    // Con la hora nueva la reserva ya cerró: nadie podría tomar el lugar apartado. No fue culpa suya, así que vuelve a
    // esperar con su turno y sin «Se acabó el tiempo» (decisión 15; la misma regla que el reformer que sale de uso, G18).
    await tx.update(waitlistEntry).set({ status: 'esperando', reformerId: null, offerExpiresAt: null, updatedAt: now }).where(ofrecidas);
  } else {
    // Una oferta nunca pasa del cierre de la reserva (`finOferta`, 2026-12-05): con la hora nueva, tampoco.
    await tx
      .update(waitlistEntry)
      .set({ offerExpiresAt: sql`least(${waitlistEntry.offerExpiresAt}, ${cierre.toISOString()}::timestamptz)`, updatedAt: now })
      .where(ofrecidas);
  }
  const label = await classLabel(tx, { ...cls, startsAt: to });
  const clase = await claseDelAviso(tx, { ...cls, startsAt: to });
  const rows = await tx
    .select({ id: booking.id, studentId: booking.studentId, reformerId: booking.reformerId })
    .from(booking)
    .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
  // Con la hora real de la base (casos de Fable del panel, 9): un recordatorio escrito antes, con la clase bloqueada,
  // queda antes que este aviso y no sale con la hora vieja (`vigencia.ts`, `movidaDespues`).
  for (const b of rows) {
    const datos = { v: VERSION_DATOS, tipo: 'clase_movida', clase, antes: cls.startsAt.toISOString(), reformer: await reformerNumber(tx, b.reformerId) } as const;
    await notifyStudent(tx, b.studentId, notices.claseMovida(b.id, label, studioTime(cls.startsAt), now), { horaReal: true, datos });
  }
  // La fila de espera también se entera (decisión 15).
  const fila = await tx
    .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
  // También con la hora real de la base: «Se liberó un lugar» armado antes, con la clase bloqueada, ya no sale (`vigencia.ts`).
  for (const w of fila) await notifyStudent(tx, w.studentId, notices.esperaMovida(w.id, cls.id, label, now), { horaReal: true });
  // Si se movió más tarde y la reserva vuelve a estar abierta, los lugares libres los ofrece la vuelta del reloj
  // (`ofrecerLugaresLibres`), como siempre.
  // A la coach, en la campana (spec del panel, parte 2, sección 7): «de antes» es la hora que tenía hasta ahora. También
  // cuando la mueve el horario de siempre (`manual: false`), salvo que enseguida le cambie la coach (`avisar: false`): ese
  // aviso ya dice la hora nueva y la de antes (`changeCoachInTx` con `antes`).
  if (opts.avisar !== false) await avisarCoach(tx, { tipo: 'movida', cls: { ...cls, startsAt: to }, antes: cls.startsAt }, actorId(actor));
  return { notified: rows.length + fila.length, cls: movida };
}

/**
 * Cambiar la coach de una sola clase (panel, tarea 11). Avisa a quien tiene lugar («Cambió tu coach»); el horario semanal
 * no cambia. Se puede hasta que termina (decisión del usuario, 2026-12-06; casos de Fable del panel, 5): la suplente que
 * llega con la clase empezada la gana y ve lo de salud y pasa lista; ya empezada, a las alumnas no se les avisa (ya están
 * ahí); a la coach, sí. El acceso de la coach (ver la clase, lo de salud, pasar lista) sale de `clases.coach_id` (`acceso`),
 * así que la de antes lo pierde y la nueva lo gana con el mismo cambio. La lista ya marcada se queda: la clase es a la
 * misma hora y la nueva coach puede corregirla mientras siga abierta.
 * `alGuardar` corre al final, en la misma transacción, con la clase bloqueada tal como estaba antes del cambio (su coach
 * «de antes»): ahí el panel escribe la bitácora. Si falla, no cambia nada. Desde Clases es un ajuste a mano
 * (`manual: true`, `ajustada_at`).
 */
export async function changeClassCoach(
  db: Db,
  actor: StudioActor,
  input: { classId: string; coachId: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ notified: number }> {
  assertStudio(actor, 'No encontramos esa clase.');
  return inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    const { notified } = await changeCoachInTx(tx, actor, cls, input.coachId, now, { manual: true });
    await alGuardar?.(tx, cls);
    return { notified };
  });
}

/**
 * El cuerpo de «Cambiar la coach de una clase», con la clase ya bloqueada. Lo usan `changeClassCoach` (`manual: true`) y el
 * horario de siempre (`manual: false`: cambia la coach y conserva sus reservas, con aviso, sin marcarla ajustada). Si la
 * clase se movió antes en la misma transacción, quien llama pasa la fila ya movida (la que devuelve `moveClassInTx`): el
 * choque de la coach se busca a la hora nueva; con `antes` (la hora que tenía antes de moverla), a la coach de antes se le
 * dice esa hora («Ya no das la clase de…») y a la nueva, la hora nueva. Devuelve la clase ya cambiada.
 */
export async function changeCoachInTx(
  tx: Tx,
  actor: StudioActor,
  cls: ClassRow,
  coachId: string,
  now: Date,
  opts: { manual: boolean; antes?: Date },
): Promise<{ notified: number; cls: ClassRow }> {
  assertStudio(actor, 'No encontramos esa clase.');
  if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
  const fin = new Date(cls.startsAt.getTime() + cls.durationMinutes * MIN);
  if (cls.closedAt || now.getTime() >= fin.getTime()) throw new UserFacingError('Esta clase ya terminó.');
  const empezo = now.getTime() >= cls.startsAt.getTime();
  if (cls.coachId === coachId) throw new UserFacingError('Ya es su coach.');
  // Solo fichas de instructora: las fundadoras de la web (barista, nutrióloga) no dan clases. Una fundadora que dé clases
  // tendría que cambiar su ficha a instructora en Equipo.
  const [coach] = isUuid(coachId)
    ? await tx
        .select({ id: teamMember.id, name: teamMember.name })
        .from(teamMember)
        .where(and(eq(teamMember.id, coachId), isNull(teamMember.removedAt), eq(teamMember.kind, 'instructora')))
        // `for share`: si alguien la está quitando del equipo, se espera y ya no se encuentra (caso 8 de Fable de la 2b).
        .for('share')
    : [];
  if (!coach) throw new UserFacingError('No encontramos a esa coach.');
  // Una coach no da dos clases a la vez (no lo dice el plan; se valida porque cuesta una consulta).
  if (await seEncima(tx, cls.startsAt, fin, { menos: cls.id, coachId: coach.id })) throw new UserFacingError(`${coachShortName(coach.name)} ya da otra clase a esa hora.`);
  // Desde Clases es una suplencia: la titular sigue siendo la de antes. Con un horario nuevo la clase ya es de la nueva (4c §3).
  const [cambiada] = await tx
    .update(classSession)
    .set({ coachId: coach.id, ...(opts.manual ? { ajustadaAt: now } : { coachTitularId: coach.id }) })
    .where(eq(classSession.id, cls.id))
    .returning();
  // Ya empezada, a las alumnas no se les avisa: ya están en el salón con la suplente.
  let notified = 0;
  if (!empezo) {
    const label = await classLabel(tx, { ...cls, coachId: coach.id });
    const rows = await tx
      .select({ id: booking.id, studentId: booking.studentId })
      .from(booking)
      .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
    for (const b of rows) await notifyStudent(tx, b.studentId, notices.coachCambiada(b.id, label, now));
    notified = rows.length;
  }
  // A la de antes y a la nueva, en la campana (spec del panel, parte 2, sección 7). A la coach sí, también ya empezada:
  // la suplente tiene que saber que la clase es suya. También cuando la cambia el horario de siempre (`manual: false`).
  await avisarCoach(
    tx,
    { tipo: 'coach', cls: { ...cls, coachId: coach.id }, coachAntes: cls.coachId, nombreNueva: coachShortName(coach.name), antes: opts.antes },
    actorId(actor),
  );
  return { notified, cls: cambiada };
}
