import { and, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, classSession, teamMember, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { coachShortName } from './coach-name';
import { SIN_MARCA, assertStudio, classLabel, inBookingTx, lockClass, notifyStudent, type ClassRow, type StudioActor } from './core';
import { notices } from './notices';
import { expireDueOffers } from './offers';
import { getBookingRules } from './rules';
import { addDays, studioInstant, studioTime } from './time';

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Mover una clase a otra hora del mismo día (2026-11-25, punto 2; decisión 4): las reservas se quedan, cada alumna recibe
 * aviso y puede cancelar sin costo aunque falten menos de las horas de cancelar (`movidaDespues`). Del mismo día para no
 * tocar el tope del Ilimitado, las pausas ni la vigencia. La fila de espera también se entera, y una oferta en pie no
 * dura más allá del nuevo cierre (decisión 15). Si la coach ya había pasado lista (se abre antes de empezar), se borra:
 * una falta marcada a la hora vieja no cuenta para la nueva.
 * `alGuardar` corre al final, en la misma transacción, con la clase bloqueada tal como estaba antes de moverla (su hora
 * «de antes»): ahí el panel escribe la bitácora. Si falla, no se mueve nada.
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
  return inBookingTx(db, async (tx) => {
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
    if (choca) throw new UserFacingError('A esa hora ya hay otra clase.');
    const rules = await getBookingRules(tx);
    // Antes de tocar las ofertas, se vencen las que ya vencieron con la hora de antes (como lo haría el reloj).
    await expireDueOffers(tx, cls, rules, now);
    // `moved_from` y `moved_at` van juntas: la hora de origen (la primera, si se mueve otra vez) y cuándo se movió.
    await tx.update(classSession).set({ startsAt: to, movedAt: now, movedFrom: cls.movedFrom ?? cls.startsAt }).where(eq(classSession.id, cls.id));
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
    for (const b of rows) await notifyStudent(tx, b.studentId, notices.claseMovida(b.id, label, studioTime(cls.startsAt), now));
    // La fila de espera también se entera (decisión 15).
    const fila = await tx
      .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    for (const w of fila) await notifyStudent(tx, w.studentId, notices.esperaMovida(w.id, cls.id, label, now));
    // Si se movió más tarde y la reserva vuelve a estar abierta, los lugares libres los ofrece la vuelta del reloj
    // (`ofrecerLugaresLibres`), como siempre.
    await alGuardar?.(tx, cls);
    return { notified: rows.length + fila.length };
  });
}

/**
 * Cambiar la coach de una sola clase (panel, tarea 11). Avisa a quien tiene lugar («Cambió tu coach»); el horario semanal
 * no cambia. El acceso de la coach (ver la clase, lo de salud, pasar lista) sale de `clases.coach_id` (`acceso`), así que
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
    if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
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
    const fin = new Date(cls.startsAt.getTime() + cls.durationMinutes * 60_000);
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
    const label = await classLabel(tx, { ...cls, coachId: coach.id });
    const rows = await tx
      .select({ id: booking.id, studentId: booking.studentId })
      .from(booking)
      .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
    for (const b of rows) await notifyStudent(tx, b.studentId, notices.coachCambiada(b.id, label, now));
    await alGuardar?.(tx, cls);
    return { notified: rows.length };
  });
}
