import { and, eq, exists, inArray, like } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, studentNotification, waitlistEntry } from '@/db/schema';
import { HOLDING } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { isUuid } from '@/lib/validation';

/** Lo más que espera un aviso para salir: si el servidor estuvo caído, al volver no llegan avisos viejos (lectura 4). */
export const MAX_AGE_MS = 24 * 60 * 60_000;

type Notice = { kind: string; dedupeKey: string; createdAt: Date };

const earliest = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b);

/**
 * El aviso de una clase movida es del último movimiento: su clave lleva la hora del cambio (`movida:<reserva>:<ms>`,
 * `espera-movida:<fila>:<ms>`). Si se movió otra vez antes de que saliera, ya diría una hora vieja y no sale.
 */
const delUltimoMovimiento = (n: Notice, movedAt: Date | null) => movedAt !== null && n.dedupeKey.split(':')[2] === String(movedAt.getTime());

async function bookingClass(db: DbOrTx, id: string | undefined) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({
      status: booking.status,
      studentId: booking.studentId,
      startsAt: classSession.startsAt,
      durationMinutes: classSession.durationMinutes,
      classStatus: classSession.status,
      movedAt: classSession.movedAt,
    })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(eq(booking.id, id));
  return row ?? null;
}

/**
 * «Cambió tu coach» sale solo si es del último cambio: si después se movió la clase, «Tu clase cambió de hora» ya nombra
 * a la coach nueva; y si la coach se cambió otra vez, el aviso más nuevo de esa reserva es el que vale. Se compara la hora
 * del cambio que lleva la clave (`coach:<reserva>:<ms>`, el `now` del servicio) y no `created_at`, que es la hora de la
 * base: así se compara con `moved_at` en la misma escala. Busca con el índice `(student_id, dedupe_key)`.
 */
async function delUltimoCambioDeCoach(db: DbOrTx, n: Notice, b: { studentId: string; movedAt: Date | null }) {
  const [, ref, ms] = n.dedupeKey.split(':');
  const cuando = Number(ms);
  if (!Number.isFinite(cuando)) return false;
  if (b.movedAt && b.movedAt.getTime() > cuando) return false;
  const suyos = await db
    .select({ key: studentNotification.dedupeKey })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, b.studentId), like(studentNotification.dedupeKey, `coach:${ref}:%`)));
  return suyos.every((x) => Number(x.key.split(':')[2]) <= cuando);
}

async function entryClass(db: DbOrTx, id: string | undefined) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({
      status: waitlistEntry.status,
      offeredAt: waitlistEntry.offeredAt,
      offerExpiresAt: waitlistEntry.offerExpiresAt,
      startsAt: classSession.startsAt,
      classStatus: classSession.status,
      movedAt: classSession.movedAt,
      // Si la dueña de la fila tiene una reserva en pie en esa clase.
      booked: exists(
        db
          .select({ one: booking.id })
          .from(booking)
          .where(and(eq(booking.studentId, waitlistEntry.studentId), eq(booking.classId, waitlistEntry.classId), inArray(booking.status, HOLDING))),
      ).mapWith(Boolean),
    })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(eq(waitlistEntry.id, id));
  return row ?? null;
}

/**
 * Hasta cuándo sirve mandar el aviso por correo o al celular. null: ya no sirve y no sale (queda «vencido»).
 * La clave la arma src/lib/booking/notices.ts: el id de la reserva o de la fila de espera va después de los dos puntos.
 */
export async function deliverableUntil(db: DbOrTx, n: Notice, now: Date): Promise<Date | null> {
  const ref = n.dedupeKey.split(':')[1];
  const maxAge = new Date(n.createdAt.getTime() + MAX_AGE_MS);
  let until: Date | null = maxAge;
  switch (n.kind) {
    case 'recordatorio': {
      const b = await bookingClass(db, ref);
      until = b && b.status === 'reservada' && b.classStatus === 'programada' ? b.startsAt : null;
      break;
    }
    case 'reserva_hecha':
    case 'reserva_cambiada':
    case 'clase_movida':
    case 'coach_cambiada': {
      // «Reserva confirmada» (o «Tu clase cambió de hora») de una reserva que ya canceló confunde: solo si sigue en pie.
      // «Tu clase cambió de hora», además, solo el del último movimiento.
      const b = await bookingClass(db, ref);
      const vigente = b && b.status === 'reservada' && b.classStatus === 'programada' && (n.kind !== 'clase_movida' || delUltimoMovimiento(n, b.movedAt));
      until = vigente && (n.kind !== 'coach_cambiada' || (await delUltimoCambioDeCoach(db, n, b))) ? earliest(b.startsAt, maxAge) : null;
      break;
    }
    case 'clase_cancelada': {
      // Hasta el final de la clase: el estudio puede cancelarla ya empezada y la alumna igual tiene que saberlo
      // (decisión del usuario, 2026-12-02).
      const b = await bookingClass(db, ref);
      until = b ? earliest(new Date(b.startsAt.getTime() + b.durationMinutes * 60_000), maxAge) : null;
      break;
    }
    case 'lugar_liberado': {
      // Solo el aviso de esta oferta: si volvió a esperar (G18) y se le ofreció otro lugar, el de la oferta anterior ya
      // no sirve (su hora de vencimiento sería otra). La clave lleva la hora en que se ofreció; sin ella (claves de
      // antes), como siempre.
      const e = await entryClass(db, ref);
      const at = n.dedupeKey.split(':')[2];
      until = e && e.status === 'ofrecida' && e.offerExpiresAt && (at === undefined || Number(at) === e.offeredAt?.getTime()) ? e.offerExpiresAt : null;
      break;
    }
    case 'tiempo_acabado': {
      // Si ya reservó la clase, ya no sirve: la oferta pudo vencer en la misma operación que le dio el lugar (`book`
      // vence las ofertas pasadas antes de que pase el reloj). Caso de Fable del 2e-avisos.
      const e = await entryClass(db, ref);
      until = e && e.classStatus === 'programada' && !e.booked ? earliest(e.startsAt, maxAge) : null;
      break;
    }
    case 'espera_movida': {
      // Mientras siga en la fila (esperando u ofrecida) y la clase en pie, hasta que empieza; solo el del último movimiento.
      const e = await entryClass(db, ref);
      const vigente = e && (e.status === 'esperando' || e.status === 'ofrecida') && e.classStatus === 'programada' && delUltimoMovimiento(n, e.movedAt);
      until = vigente ? earliest(e.startsAt, maxAge) : null;
      break;
    }
    case 'lugar_para_todas': {
      // Mientras siga en la fila (si ya reservó o salió, no) y antes de que se cierre la reserva: `cierraMinutos`
      // antes de la clase (2e-espera, lectura 17).
      const e = await entryClass(db, ref);
      if (!e || e.status !== 'esperando' || e.classStatus !== 'programada') {
        until = null;
        break;
      }
      const { cierraMinutos } = await getBookingRules(db);
      until = earliest(new Date(e.startsAt.getTime() - cierraMinutos * 60_000), maxAge);
      break;
    }
  }
  return until && until.getTime() > now.getTime() ? until : null;
}
