import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { assertBookable, assertNotBooked, insertBooking, type BookResult } from './book';
import {
  addMovement,
  assertActsFor,
  classLabel,
  classOfBooking,
  inBookingTx,
  loadPackages,
  lockClasses,
  lockOwnBooking,
  lockStudent,
  notifyStudent,
  usedThatDay,
  type BookingActor,
  type ClassRow,
} from './core';
import { cancelKind, fitsSamePackage } from './decide';
import { notices } from './notices';
import { closeOwnEntries, expireDueOffers, offerFreePlaces, reformerForStudent, retryOffers, settleDueOffers } from './offers';
import { getBookingRules } from './rules';

/**
 * Cambiar una reserva a otra clase (regla 5), en un solo paso: o se sueltan y se toman las dos, o ninguna.
 * Solo si para la clase que deja faltan al menos las horas de cancelar, y la nueva tiene que caber en el mismo paquete.
 * Si en la clase nueva ya se le apartó un reformer, se queda con ese (salvo que pida otro).
 */
export async function moveBooking(db: Db, actor: BookingActor, input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }, now: Date): Promise<BookResult> {
  assertActsFor(actor, input.studentId, 'No encontramos esa reserva.');
  const fromClassId = await classOfBooking(db, input.bookingId, input.studentId);
  if (fromClassId === input.toClassId) throw new UserFacingError('Elige una clase distinta a la que ya tienes.');
  await settleDueOffers(db, input.toClassId, now);
  return inBookingTx(
    db,
    async (tx) => {
      const rules = await getBookingRules(tx);
      const classes = await lockClasses(tx, [fromClassId, input.toClassId]);
      const from = classes.get(fromClassId) as ClassRow;
      const to = classes.get(input.toClassId) as ClassRow;
      // Una oferta vencida en la clase nueva no aparta su reformer, aunque el reloj todavía no haya pasado.
      await expireDueOffers(tx, to, rules, now);
      await lockStudent(tx, input.studentId);
      const old = await lockOwnBooking(tx, input.bookingId, input.studentId);
      const kind = cancelKind(from.startsAt, now, rules);
      if (kind === 'ya_empezo') throw new UserFacingError('Esta clase ya empezó.');
      if (kind !== 'a_tiempo') {
        throw new UserFacingError(`Faltan menos de ${rules.cancelarHoras} horas para tu clase, así que ya no se puede cambiar.`);
      }
      assertBookable(to, now, rules);
      await assertNotBooked(tx, input.studentId, to.id);
      // El mismo paquete tiene que servir para la clase nueva. En el Ilimitado el tope del día es por alumna,
      // sin contar la reserva que deja.
      const packages = await loadPackages(tx, input.studentId);
      const pkg = packages.find((p) => p.id === old.packageId);
      const thatDay = await usedThatDay(tx, input.studentId, to.localDate, rules, old.id);
      if (!pkg || !fitsSamePackage(packages, old.packageId, to.localDate, thatDay, rules)) throw new UserFacingError('Esa clase queda fuera de tu paquete. Elige otra fecha.');
      const chosen = await reformerForStudent(tx, to.id, input.studentId, input.reformerId, now);
      await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now }).where(eq(booking.id, old.id));
      await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: 1, reason: 'cambio', bookingId: old.id });
      const result = await insertBooking(tx, actor, { studentId: input.studentId, cls: to, reformer: chosen, pkg, reason: 'cambio', rules, now });
      await notifyStudent(tx, input.studentId, notices.reservaCambiada(result.bookingId, await classLabel(tx, to), chosen.number, now));
      // Si estaba en la fila de la clase nueva, sale de ella. Si tenía apartado otro reformer, ese queda libre para la
      // fila; si se quedó con el mismo, no se liberó nada (para todas, no se vuelve a avisar).
      const held = await closeOwnEntries(tx, input.studentId, to.id, now);
      if (held) await (held === chosen.id ? retryOffers : offerFreePlaces)(tx, to, rules, now);
      // El lugar que deja en la otra clase se le ofrece a su lista de espera (regla 7), después de vencer
      // las ofertas de esa clase que ya pasaron de su hora.
      await expireDueOffers(tx, from, rules, now);
      await offerFreePlaces(tx, from, rules, now);
      return result;
    },
    { placeTaken: true },
  );
}
