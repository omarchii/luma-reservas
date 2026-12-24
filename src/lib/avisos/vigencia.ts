import { and, eq, exists, gt, inArray, like, ne } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, studentNotification, waitlistEntry } from '@/db/schema';
import { HOLDING } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioInstant } from '@/lib/booking/time';
import { isUuid } from '@/lib/validation';

/** Lo más que espera un aviso para salir: si el servidor estuvo caído, al volver no llegan avisos viejos (lectura 4). */
export const MAX_AGE_MS = 24 * 60 * 60_000;

/** `id` y `studentId` los traen las filas de la bandeja y de la entrega; solo los pide «le llegó otro más nuevo» (R23). */
type Notice = { kind: string; dedupeKey: string; createdAt: Date; id?: string; studentId?: string };

const earliest = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b);

/**
 * El aviso de una clase movida es del último movimiento: su clave lleva la hora del cambio (`movida:<reserva>:<ms>`,
 * `espera-movida:<fila>:<ms>`). Si se movió otra vez antes de que saliera, ya diría una hora vieja y no sale.
 */
const delUltimoMovimiento = (n: Notice, movedAt: Date | null) => movedAt !== null && n.dedupeKey.split(':')[2] === String(movedAt.getTime());

/** La hora del cambio que lleva la clave (`movida:<reserva>:<ms>`, `coach:<reserva>:<ms>`), el `now` del servicio. */
export const horaDeLaClave = (key: string) => Number(key.split(':')[2]);

async function bookingClass(db: DbOrTx, id: string | undefined) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({
      status: booking.status,
      studentId: booking.studentId,
      classId: booking.classId,
      reformerId: booking.reformerId,
      startsAt: classSession.startsAt,
      durationMinutes: classSession.durationMinutes,
      classStatus: classSession.status,
      movedAt: classSession.movedAt,
      localDate: classSession.localDate,
      classCancelledAt: classSession.cancelledAt,
    })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(eq(booking.id, id));
  return row ?? null;
}

/** ¿Tiene ahora una reserva en pie en esa clase? */
async function estaAnotada(db: DbOrTx, b: { studentId: string; classId: string }) {
  const [suya] = await db
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.studentId, b.studentId), eq(booking.classId, b.classId), inArray(booking.status, HOLDING)))
    .limit(1);
  return suya !== undefined;
}

/** A qué hora empieza la clase de la reserva que nombra el aviso (`<tipo>:<reserva>…`). null: no nombra una. */
export async function empiezaSuClase(db: DbOrTx, n: { dedupeKey: string }): Promise<Date | null> {
  return (await bookingClass(db, n.dedupeKey.split(':')[1]))?.startsAt ?? null;
}

/**
 * «Cambió tu coach» sale solo si es del último cambio: si después se movió la clase, «Tu clase cambió de hora» ya nombra
 * a la coach nueva; y si la coach se cambió otra vez, el aviso más nuevo de esa reserva es el que vale. Se compara la hora
 * del cambio que lleva la clave (`coach:<reserva>:<ms>`, el `now` del servicio) y no `created_at`, que es la hora de la
 * base: así se compara con `moved_at` en la misma escala. Busca con el índice `(student_id, dedupe_key)`.
 */
async function delUltimoCambioDeCoach(db: DbOrTx, n: Notice, b: { studentId: string; movedAt: Date | null }) {
  const [, ref] = n.dedupeKey.split(':');
  const cuando = horaDeLaClave(n.dedupeKey);
  if (!Number.isFinite(cuando)) return false;
  if (b.movedAt && b.movedAt.getTime() > cuando) return false;
  const suyos = await db
    .select({ key: studentNotification.dedupeKey })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, b.studentId), like(studentNotification.dedupeKey, `coach:${ref}:%`)));
  return suyos.every((x) => horaDeLaClave(x.key) <= cuando);
}

/**
 * «Cambiamos tu lugar» sale solo si nombra el reformer que la reserva tiene ahora (el cuarto pedazo de la clave,
 * `lugar:<reserva>:<ms>:<reformer>`): si su reformer nuevo también salió de uso, o si ella misma cambió de lugar, el aviso
 * nombraría un número que ya no es el suyo. Se compara con la reserva y no por la hora de la clave: dos personas que sacan
 * reformers casi a la vez pueden guardar en el orden contrario al de sus horas (revisión de calidad de la tarea 14, M1).
 */
const delReformerDeAhora = (n: Notice, reformerId: string | null) => reformerId !== null && n.dedupeKey.split(':')[3] === reformerId;

/**
 * «Reserva confirmada» y «El estudio cambió tu reserva» (solo los del estudio o los de su compra, R21: lo que hace ella ya no deja aviso, G4) y el recordatorio dicen la hora de la clase al crearse. Si la clase se movió después, ya dirían
 * la de antes: no salen (le llega «Tu clase cambió de hora», que va a toda reserva en pie al moverla). Sus claves no
 * llevan hora; se compara con la de «Tu clase cambió de hora» de esa reserva por `created_at`, las dos de la base.
 */
async function movidaDespues(db: DbOrTx, n: Notice, studentId: string) {
  const [, ref] = n.dedupeKey.split(':');
  const [despues] = await db
    .select({ id: studentNotification.id })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), like(studentNotification.dedupeKey, `movida:${ref}:%`), gt(studentNotification.createdAt, n.createdAt)))
    .limit(1);
  return despues !== undefined;
}

/** «Se liberó un lugar» armado antes de «Cambió la hora de la clase» de esa fila: las dos horas de la base. */
async function esperaMovidaDespues(db: DbOrTx, n: Notice, studentId: string) {
  const [, ref] = n.dedupeKey.split(':');
  const [despues] = await db
    .select({ id: studentNotification.id })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), like(studentNotification.dedupeKey, `espera-movida:${ref}:%`), gt(studentNotification.createdAt, n.createdAt)))
    .limit(1);
  return despues !== undefined;
}

async function entryClass(db: DbOrTx, id: string | undefined) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({
      status: waitlistEntry.status,
      studentId: waitlistEntry.studentId,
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
      until = b && b.status === 'reservada' && b.classStatus === 'programada' && !(await movidaDespues(db, n, b.studentId)) ? b.startsAt : null;
      break;
    }
    case 'reserva_hecha':
    case 'reserva_cambiada':
    case 'clase_movida':
    case 'coach_cambiada': {
      // «Reserva confirmada» (o «Tu clase cambió de hora») de una reserva que ya canceló confunde: solo si sigue en pie.
      // «Tu clase cambió de hora», además, solo el del último movimiento. Si después se cambió la coach, sale igual
      // (revisión final, decidido): dice la hora nueva y que puede cancelar sin costo; si nombra a la coach de antes,
      // «Cambió tu coach» llega después y lo corrige. «Reserva confirmada» y «El estudio cambió tu reserva» (los dos,
      // solo del estudio o de su compra, R21), solo si la clase no se movió después.
      const b = await bookingClass(db, ref);
      const vigente = b && b.status === 'reservada' && b.classStatus === 'programada' && (n.kind !== 'clase_movida' || delUltimoMovimiento(n, b.movedAt));
      const sigue =
        vigente &&
        (n.kind !== 'coach_cambiada' || (await delUltimoCambioDeCoach(db, n, b))) &&
        ((n.kind !== 'reserva_hecha' && n.kind !== 'reserva_cambiada') || !(await movidaDespues(db, n, b.studentId)));
      until = sigue ? earliest(b.startsAt, maxAge) : null;
      break;
    }
    case 'lugar_cambiado': {
      // Como «Cambió tu coach»: mientras la reserva siga en pie y la clase también, hasta que empieza (o 24 horas), y solo si
      // nombra el reformer que tiene ahora. Si después se movió la clase, sale igual: es el único aviso que le dice su reformer.
      const b = await bookingClass(db, ref);
      const sigue = b && b.status === 'reservada' && b.classStatus === 'programada' && delReformerDeAhora(n, b.reformerId);
      until = sigue ? earliest(b.startsAt, maxAge) : null;
      break;
    }
    case 'clase_cancelada':
    case 'reserva_cancelada': {
      // «El estudio canceló tu reserva» (casos de Fable del panel, 2), igual: la reserva ya está cancelada a propósito.
      // Hasta el final de la clase: el estudio puede cancelarla ya empezada y la alumna igual tiene que saberlo
      // (decisión del usuario, 2026-12-02).
      // Si el estudio la canceló ya terminada (una clase que no se dio; casos de Fable del panel, 1), hasta que acaba ese día.
      const b = await bookingClass(db, ref);
      // Si la clase sigue (o se volvió a abrir) y ella ya reservó otra vez, le haría creer que no tiene lugar.
      if (b?.classStatus === 'programada' && (await estaAnotada(db, b))) {
        until = null;
        break;
      }
      const fin = b ? new Date(b.startsAt.getTime() + b.durationMinutes * 60_000) : null;
      const despues = b?.classCancelledAt != null && fin !== null && b.classCancelledAt.getTime() >= fin.getTime();
      until = b && fin ? earliest(despues ? studioInstant(addDays(b.localDate, 1), '00:00') : fin, maxAge) : null;
      break;
    }
    case 'meta':
      // «Llegaste a N clases» no depende de nada más: vale sus 24 horas (R23), pasadas ya no sale.
      break;
    case 'textos_cambiaron':
    case 'regla_cambia': {
      // R23: si después le llegó otro del mismo tipo (otra versión del permiso, otro cambio de la regla), el viejo ya
      // dice algo que dejó de ser cierto: no sale. Si no, sus 24 horas.
      const [otro] =
        n.id && n.studentId
          ? await db
              .select({ id: studentNotification.id })
              .from(studentNotification)
              .where(and(eq(studentNotification.studentId, n.studentId), eq(studentNotification.kind, n.kind), ne(studentNotification.id, n.id), gt(studentNotification.createdAt, n.createdAt)))
              .limit(1)
          : [];
      until = otro ? null : maxAge;
      break;
    }
    case 'lugar_liberado': {
      // Solo el aviso de esta oferta: si volvió a esperar (G18) y se le ofreció otro lugar, el de la oferta anterior ya
      // no sirve (su hora de vencimiento sería otra). La clave lleva la hora en que se ofreció; sin ella (claves de
      // antes), como siempre. Si la clase se movió después de ofrecerlo, sale igual (revisión final, a propósito): es el
      // único aviso que le dice que tiene un lugar apartado («Cambió la hora de la clase» dice «Sigues en la lista»), y la
      // pantalla donde lo toma ya enseña la hora nueva y el tiempo que le queda. Si con la hora nueva la reserva ya cerró,
      // la oferta vuelve a «esperando» y este aviso deja de salir.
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
      // Armado antes de que el estudio moviera la clase, diría la hora de antes (casos de Fable del panel, 9): no sale.
      // «Cambió la hora de la clase» ya le llega a la fila. Los dos se escriben con la clase bloqueada y con la hora real
      // de la base (`clock_timestamp()`): se compara su `created_at`, como `movidaDespues`, y no la hora de cada servidor.
      if (!e || e.status !== 'esperando' || e.classStatus !== 'programada' || (e.movedAt !== null && (await esperaMovidaDespues(db, n, e.studentId)))) {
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
