import { and, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, waitlistEntry } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { isUuid } from '@/lib/validation';

/** Lo más que espera un aviso para salir: si el servidor estuvo caído, al volver no llegan avisos viejos (lectura 4). */
export const MAX_AGE_MS = 24 * 60 * 60_000;

type Notice = { kind: string; dedupeKey: string; createdAt: Date };

const earliest = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b);

async function bookingClass(db: DbOrTx, id: string | undefined) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({ status: booking.status, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes, classStatus: classSession.status })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(eq(booking.id, id));
  return row ?? null;
}

async function entryClass(db: DbOrTx, id: string | undefined) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({
      studentId: waitlistEntry.studentId,
      classId: waitlistEntry.classId,
      status: waitlistEntry.status,
      offeredAt: waitlistEntry.offeredAt,
      offerExpiresAt: waitlistEntry.offerExpiresAt,
      startsAt: classSession.startsAt,
      classStatus: classSession.status,
    })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(eq(waitlistEntry.id, id));
  return row ?? null;
}

/** Si la alumna tiene una reserva en pie en esa clase. */
async function hasBooking(db: DbOrTx, studentId: string, classId: string) {
  const [row] = await db
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), eq(booking.classId, classId), eq(booking.status, 'reservada')))
    .limit(1);
  return !!row;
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
    case 'reserva_cambiada': {
      // «Reserva confirmada» de una reserva que ya canceló confunde: solo si sigue en pie.
      const b = await bookingClass(db, ref);
      until = b && b.status === 'reservada' && b.classStatus === 'programada' ? earliest(b.startsAt, maxAge) : null;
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
      until = e && e.classStatus === 'programada' && !(await hasBooking(db, e.studentId, e.classId)) ? earliest(e.startsAt, maxAge) : null;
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
