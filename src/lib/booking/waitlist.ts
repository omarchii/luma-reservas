import { and, eq, inArray } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { assertBookable, assertNotBooked, insertBooking, type BookResult } from './book';
import { reservaCerrada } from './decide';
import { diasAbiertos } from './dias-abiertos';
import {
  NoCreditError,
  assertActsFor,
  availablePackage,
  classLabel,
  freeReformers,
  inBookingTx,
  lockClass,
  lockStudent,
  notifyStudent,
  type BookingActor,
  type ClassRow,
} from './core';
import { notices } from './notices';
import { expireDueOffers, expireOffer, forgetTimeUp, heldReformer, offerFreePlaces, reformerForStudent, settleDueOffers, type EntryRow } from './offers';
import { getBookingRules } from './rules';

/** Su lugar en la fila ya no existe (salió, se le acabó el tiempo, ya tomó el lugar) o no es suyo. */
export const NOT_IN_LIST = 'Ya no estás en esa lista.';

/** «Ya no estás en esa lista.»: la pantalla lo reconoce sin comparar el texto (2e-espera, tareas 6 y 7). */
export class NotInListError extends UserFacingError {
  constructor() {
    super(NOT_IN_LIST);
    this.name = 'NotInListError';
  }
}

export const TODAVIA_HAY_LUGAR = 'Esta clase todavía tiene lugar: resérvala.';
export const SIN_CLASE_PARA_ANOTARSE = 'Para anotarte necesitas tener una clase disponible para ese día.';

/** De qué clase es un lugar en la fila de la alumna. Lectura sin bloqueo, solo para saber qué clase bloquear. */
async function classOfEntry(db: DbOrTx, entryId: string, studentId: string): Promise<string> {
  const [row] = isUuid(entryId)
    ? await db
        .select({ classId: waitlistEntry.classId })
        .from(waitlistEntry)
        .where(and(eq(waitlistEntry.id, entryId), eq(waitlistEntry.studentId, studentId)))
    : [];
  if (!row) throw new NotInListError();
  return row.classId;
}

/** El lugar en la fila de la alumna, bloqueado. Con la clase ya bloqueada. Cada operación revisa su estado. */
async function lockOwnEntry(tx: Tx, entryId: string, studentId: string): Promise<EntryRow> {
  const [row] = await tx
    .select()
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.id, entryId), eq(waitlistEntry.studentId, studentId)))
    .for('no key update');
  if (!row) throw new NotInListError();
  return row;
}

/**
 * Anotarse en la lista de espera de una clase llena. No cuesta: la clase se descuenta al tomar el lugar. `alGuardar` corre
 * al final, en la misma transacción y con la clase bloqueada (como en `book`): ahí el panel avisa y escribe la bitácora
 * cuando la anota el equipo.
 */
export async function joinWaitlist(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; classId: string },
  now: Date,
  alGuardar?: (tx: Tx, r: { cls: ClassRow; entryId: string }) => Promise<void>,
): Promise<{ entryId: string }> {
  assertActsFor(actor, input.studentId, 'No encontramos tu cuenta.');
  await settleDueOffers(db, input.classId, now);
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    const cls = await lockClass(tx, input.classId);
    await expireDueOffers(tx, cls, rules, now);
    assertBookable(cls, now, rules, await diasAbiertos(tx, cls.localDate));
    await lockStudent(tx, input.studentId);
    await assertNotBooked(tx, input.studentId, cls.id);
    const mine = await tx
      .select({ id: waitlistEntry.id })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.studentId, input.studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    if (mine.length > 0) throw new UserFacingError('Ya estás en la lista de esta clase.');
    if ((await freeReformers(tx, cls.id)).length > 0) throw new UserFacingError(TODAVIA_HAY_LUGAR);
    if (!(await availablePackage(tx, input.studentId, cls.localDate, rules))) throw new NoCreditError(SIN_CLASE_PARA_ANOTARSE);
    const [row] = await tx.insert(waitlistEntry).values({ classId: cls.id, studentId: input.studentId, createdAt: now, updatedAt: now }).returning({ id: waitlistEntry.id });
    await alGuardar?.(tx, { cls, entryId: row.id });
    return { entryId: row.id };
  });
}

/**
 * Salir de la lista. Si tenía un lugar apartado («No lo quiero»), pasa a la siguiente.
 * Si a su oferta ya se le había acabado el tiempo, se vence como lo haría el reloj (con su aviso) y queda fuera.
 */
export async function leaveWaitlist(db: Db, actor: BookingActor, input: { studentId: string; entryId: string }, now: Date): Promise<void> {
  assertActsFor(actor, input.studentId, NOT_IN_LIST);
  const classId = await classOfEntry(db, input.entryId, input.studentId);
  await settleDueOffers(db, classId, now);
  await inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    const cls = await lockClass(tx, classId);
    // Las ofertas que ya pasaron de su hora (la suya también) se vencen aquí, aunque el reloj no haya pasado.
    await expireDueOffers(tx, cls, rules, now);
    const entry = await lockOwnEntry(tx, input.entryId, input.studentId);
    if (entry.status !== 'esperando' && entry.status !== 'ofrecida') throw new NotInListError();
    await tx.update(waitlistEntry).set({ status: 'retirada', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
    if (entry.status === 'ofrecida') await offerFreePlaces(tx, cls, rules, now);
  });
}

export type AcceptResult = { ok: true; booking: BookResult } | { ok: false; reason: 'se_acabo_el_tiempo' | 'sin_clase' | 'sin_lugar' };

/**
 * Tomar el lugar que se le ofreció. Aquí se descuenta la clase.
 * Si el tiempo ya pasó, o ya no tiene clase para ese día, el lugar pasa a la siguiente; si el reformer apartado salió
 * de uso y no hay otro, vuelve a esperar. Se devuelve el motivo (no se lanza: lo que se escribió tiene que quedar guardado).
 * Una oferta vencida no se toma aunque el reloj todavía no la haya marcado: aquí se compara con `now`.
 */
export async function acceptOffer(db: Db, actor: BookingActor, input: { studentId: string; entryId: string }, now: Date): Promise<AcceptResult> {
  assertActsFor(actor, input.studentId, NOT_IN_LIST);
  const classId = await classOfEntry(db, input.entryId, input.studentId);
  await settleDueOffers(db, classId, now);
  return inBookingTx(
    db,
    async (tx): Promise<AcceptResult> => {
      const rules = await getBookingRules(tx);
      const cls = await lockClass(tx, classId);
      // Las ofertas que ya pasaron de su hora (la suya también) se vencen aquí, aunque el reloj no haya pasado.
      await expireDueOffers(tx, cls, rules, now);
      await lockStudent(tx, input.studentId);
      const entry = await lockOwnEntry(tx, input.entryId, input.studentId);
      // Ya vencida (por el reloj o justo arriba): para la alumna es lo mismo, se acabó el tiempo.
      if (entry.status === 'vencida') return { ok: false, reason: 'se_acabo_el_tiempo' };
      // Ya se le había ofrecido y volvió a esperar porque su reformer salió de uso (G18, al tocar en otro aparato o al
      // vencer sin tocar, DUDA 1): la misma respuesta que la primera vez.
      if (entry.status === 'esperando' && entry.offeredAt) return { ok: false, reason: 'sin_lugar' };
      if (entry.status === 'esperando') throw new UserFacingError('Todavía no se libera un lugar para ti.');
      if (entry.status !== 'ofrecida' || !entry.reformerId || !entry.offerExpiresAt) throw new NotInListError();
      // La clase ya empezó o el estudio la canceló: su lista se cierra sin aviso y el lugar no pasa a nadie.
      if (cls.status !== 'programada' || now.getTime() >= cls.startsAt.getTime()) {
        await tx.update(waitlistEntry).set({ status: 'vencida', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
        return { ok: false, reason: 'se_acabo_el_tiempo' };
      }
      // La oferta nunca pasa del cierre de la reserva (`finOferta`); si el estudio subió `cierraMinutos` después de
      // ofrecerla, el cierre también la vence (ROMPE 1 de los casos de Fable, opción b).
      const cerrada = reservaCerrada(cls.startsAt, now, rules);
      if (now.getTime() >= entry.offerExpiresAt.getTime() || cerrada) {
        // Si su reformer salió de uso y no queda otro, no se venció: volvió a esperar con su turno (DUDA 1, G18); con la
        // reserva cerrada, siempre se vence.
        return { ok: false, reason: (await expireOffer(tx, entry, cls, rules, now, { cerrada })) ? 'se_acabo_el_tiempo' : 'sin_lugar' };
      }
      const pkg = await availablePackage(tx, input.studentId, cls.localDate, rules);
      if (!pkg) {
        await tx.update(waitlistEntry).set({ status: 'vencida', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
        await offerFreePlaces(tx, cls, rules, now);
        return { ok: false, reason: 'sin_clase' };
      }
      await assertNotBooked(tx, input.studentId, cls.id);
      // El reformer apartado, o, si el estudio lo dejó de usar, otro libre (como al reservar). Si no queda ninguno, vuelve
      // a esperar con su mismo turno y sin descontar nada: si es por turnos, el siguiente lugar que se libere es para ella
      // primero; si ya es para todas, le llega el aviso como a las demás (G18).
      if (!(await heldReformer(tx, input.studentId, cls.id, now)) && (await freeReformers(tx, cls.id)).length === 0) {
        await tx.update(waitlistEntry).set({ status: 'esperando', reformerId: null, offerExpiresAt: null, updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
        return { ok: false, reason: 'sin_lugar' };
      }
      const chosen = await reformerForStudent(tx, cls.id, input.studentId, undefined, now);
      await tx.update(waitlistEntry).set({ status: 'aceptada', updatedAt: now }).where(eq(waitlistEntry.id, entry.id));
      const result = await insertBooking(tx, actor, { studentId: input.studentId, cls, reformer: chosen, pkg, reason: 'reserva', rules, now });
      // Tomó su lugar ella: ya está en Mis clases (G4), sin «Reserva confirmada».
      if (actor.kind !== 'alumna') await notifyStudent(tx, input.studentId, notices.reservaHecha(result.bookingId, await classLabel(tx, cls), chosen.number));
      // Si antes se le acabó el tiempo en esta clase (y volvió a anotarse), ese aviso ya no va: la clase es suya.
      await forgetTimeUp(tx, input.studentId, cls.id);
      return { ok: true, booking: result };
    },
    { placeTaken: true },
  );
}
