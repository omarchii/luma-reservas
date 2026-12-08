import { and, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, classSession, teamMember, waitlistEntry } from '@/db/schema';
import { avisarCoach } from '@/lib/equipo/avisos-coach';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { coachShortName } from './coach-name';
import { SIN_MARCA, actorId, assertStudio, classLabel, inBookingTx, lockClass, notifyStudent, pgConstraint, type ClassRow, type StudioActor } from './core';
import { notices } from './notices';
import { expireDueOffers } from './offers';
import { getBookingRules } from './rules';
import { addDays, studioInstant, studioTime } from './time';

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const YA_HAY_OTRA = 'A esa hora ya hay otra clase.';
/** Un solo salón: no hay dos clases en pie a la misma hora (`class_session_start_idx`). */
const UNA_POR_HORA = 'class_session_start_idx';

/**
 * Mover una clase a otra hora del mismo día (2026-11-25, punto 2; decisión 4): las reservas se quedan, cada alumna recibe
 * aviso y puede cancelar sin costo aunque falten menos de las horas de cancelar (`movidaDespues`). Del mismo día para no
 * tocar el tope del Ilimitado, las pausas ni la vigencia. La fila de espera también se entera, y una oferta en pie no
 * dura más allá del nuevo cierre (decisión 15). Si la coach ya había pasado lista (se abre antes de empezar), se borra:
 * una falta marcada a la hora vieja no cuenta para la nueva.
 * `alGuardar` corre al final, en la misma transacción, con la clase bloqueada tal como estaba antes de moverla (su hora
 * «de antes»): ahí el panel escribe la bitácora. Si falla, no se mueve nada.
 * Dos movimientos del mismo día van uno detrás del otro (casos de Fable del panel, 10): cada uno busca choques sin ver lo
 * que el otro no ha guardado, así que antes del candado de la clase se toma uno por día (`pg_advisory_xact_lock`). Solo lo
 * toma `moveClass` y siempre antes que cualquier fila, así que no cambia el orden clase → alumnas → reservas ni se cruza
 * con `closeDay` o `cancelClass` (que no lo piden). Si otra cosa crea una clase a esa misma hora a la vez, el índice de
 * una clase por hora lo frena y se dice igual: «A esa hora ya hay otra clase.».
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
    return await moverEnTx(db, actor, input, now, alGuardar);
  } catch (err) {
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(YA_HAY_OTRA);
    throw err;
  }
}

async function moverEnTx(
  db: Db,
  actor: StudioActor,
  input: { classId: string; time: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ notified: number }> {
  return inBookingTx(db, async (tx) => {
    // El día de la clase se lee sin candado (mover no lo cambia) para tomar el candado del día antes que el de la clase.
    const [dia] = isUuid(input.classId) ? await tx.select({ localDate: classSession.localDate }).from(classSession).where(eq(classSession.id, input.classId)) : [];
    if (dia) await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`luma:clases.mover:${dia.localDate}`}))`);
    const cls = await lockClass(tx, input.classId);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
    const to = studioInstant(cls.localDate, input.time);
    if (to.getTime() === cls.startsAt.getTime()) throw new UserFacingError('Elige una hora distinta.');
    if (to.getTime() <= now.getTime()) throw new UserFacingError('Esa hora ya pasó.');
    const fin = new Date(to.getTime() + cls.durationMinutes * 60_000);
    // Del mismo día (decisión 4): también tiene que terminar ese día, antes de la medianoche de Cancún.
    if (fin.getTime() > studioInstant(addDays(cls.localDate, 1), '00:00').getTime()) throw new UserFacingError('A esa hora la clase terminaría al día siguiente. Elige una más temprano.');
    const [choca] = await tx
      .select({ id: classSession.id })
      .from(classSession)
      .where(
        and(
          eq(classSession.status, 'programada'),
          ne(classSession.id, cls.id),
          sql`${classSession.startsAt} < ${fin.toISOString()}::timestamptz`,
          sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${to.toISOString()}::timestamptz`,
        ),
      );
    if (choca) throw new UserFacingError(YA_HAY_OTRA);
    const rules = await getBookingRules(tx);
    // Antes de tocar las ofertas, se vencen las que ya vencieron con la hora de antes (como lo haría el reloj).
    await expireDueOffers(tx, cls, rules, now);
    // `moved_from` es la hora de origen (la primera, si se mueve otra vez); `moved_at`, cuándo se movió. Si regresa a su
    // hora de origen, `moved_from` se vacía (el panel ya no dice «antes a las …»; casos de Fable del panel, 14), pero
    // `moved_at` se queda: el aviso de este movimiento sale y quien tenía lugar conserva el cancelar sin costo.
    const origen = cls.movedFrom ?? cls.startsAt;
    await tx
      .update(classSession)
      .set({ startsAt: to, movedAt: now, movedFrom: origen.getTime() === to.getTime() ? null : origen })
      .where(eq(classSession.id, cls.id));
    // La lista ya marcada (desde `listaAbreMinutos` antes de la hora vieja) se borra: se vuelve a pasar a la hora nueva.
    await tx
      .update(booking)
      .set({ ...SIN_MARCA, updatedAt: now })
      .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada'), isNotNull(booking.attendance)));
    const ofrecidas = and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.status, 'ofrecida'));
    const cierre = new Date(to.getTime() - rules.cierraMinutos * 60_000);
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
    const rows = await tx
      .select({ id: booking.id, studentId: booking.studentId })
      .from(booking)
      .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
    // Con la hora real de la base (casos de Fable del panel, 9): un recordatorio escrito antes, con la clase bloqueada,
    // queda antes que este aviso y no sale con la hora vieja (`vigencia.ts`, `movidaDespues`).
    for (const b of rows) await notifyStudent(tx, b.studentId, notices.claseMovida(b.id, label, studioTime(cls.startsAt), now), { horaReal: true });
    // La fila de espera también se entera (decisión 15).
    const fila = await tx
      .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    // También con la hora real de la base: «Se liberó un lugar» armado antes, con la clase bloqueada, ya no sale (`vigencia.ts`).
    for (const w of fila) await notifyStudent(tx, w.studentId, notices.esperaMovida(w.id, cls.id, label, now), { horaReal: true });
    // Si se movió más tarde y la reserva vuelve a estar abierta, los lugares libres los ofrece la vuelta del reloj
    // (`ofrecerLugaresLibres`), como siempre.
    // A la coach, en la campana (spec del panel, parte 2, sección 7): «de antes» es la hora que tenía hasta ahora.
    await avisarCoach(tx, { tipo: 'movida', cls: { ...cls, startsAt: to }, antes: cls.startsAt }, actorId(actor));
    await alGuardar?.(tx, cls);
    return { notified: rows.length + fila.length };
  });
}

/**
 * Cambiar la coach de una sola clase (panel, tarea 11). Avisa a quien tiene lugar («Cambió tu coach»); el horario semanal
 * no cambia. Se puede hasta que termina (decisión del usuario, 2026-12-06; casos de Fable del panel, 5): la suplente que
 * llega con la clase empezada la gana y ve lo de salud y pasa lista; ya empezada, a las alumnas no se les avisa (ya están ahí); a la coach, sí. El acceso de la coach (ver la clase, lo de salud, pasar lista) sale de `clases.coach_id` (`acceso`), así que
 * la de antes lo pierde y la nueva lo gana con el mismo cambio. La lista ya marcada se queda: la clase es a la misma hora
 * y la nueva coach puede corregirla mientras siga abierta.
 * `alGuardar` corre al final, en la misma transacción, con la clase bloqueada tal como estaba antes del cambio (su coach
 * «de antes»): ahí el panel escribe la bitácora. Si falla, no cambia nada.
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
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    const fin = new Date(cls.startsAt.getTime() + cls.durationMinutes * 60_000);
    if (cls.closedAt || now.getTime() >= fin.getTime()) throw new UserFacingError('Esta clase ya terminó.');
    const empezo = now.getTime() >= cls.startsAt.getTime();
    if (cls.coachId === input.coachId) throw new UserFacingError('Ya es su coach.');
    // Solo fichas de instructora: las fundadoras de la web (barista, nutrióloga) no dan clases. Una fundadora que dé clases
    // tendría que cambiar su ficha a instructora en Equipo.
    const [coach] = isUuid(input.coachId)
      ? await tx
          .select({ id: teamMember.id, name: teamMember.name })
          .from(teamMember)
          .where(and(eq(teamMember.id, input.coachId), isNull(teamMember.removedAt), eq(teamMember.kind, 'instructora')))
      : [];
    if (!coach) throw new UserFacingError('No encontramos a esa coach.');
    // Una coach no da dos clases a la vez (no lo dice el plan; se valida porque cuesta una consulta).
    const [choca] = await tx
      .select({ id: classSession.id })
      .from(classSession)
      .where(
        and(
          eq(classSession.coachId, coach.id),
          eq(classSession.status, 'programada'),
          ne(classSession.id, cls.id),
          sql`${classSession.startsAt} < ${fin.toISOString()}::timestamptz`,
          sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${cls.startsAt.toISOString()}::timestamptz`,
        ),
      );
    if (choca) throw new UserFacingError(`${coachShortName(coach.name)} ya da otra clase a esa hora.`);
    await tx.update(classSession).set({ coachId: coach.id }).where(eq(classSession.id, cls.id));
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
    // la suplente tiene que saber que la clase es suya.
    await avisarCoach(tx, { tipo: 'coach', cls: { ...cls, coachId: coach.id }, coachAntes: cls.coachId, nombreNueva: coachShortName(coach.name) }, actorId(actor));
    await alGuardar?.(tx, cls);
    return { notified };
  });
}
