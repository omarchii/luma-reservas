import { eq } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking } from '@/db/schema';
import { soltarPorReservaTx } from '@/lib/compra/lugar';
import { UserFacingError } from '@/lib/errors';
import { assertBookable, assertNotBooked, insertBooking, type BookResult } from './book';
import { diasAbiertos } from './dias-abiertos';
import {
  SIN_MARCA,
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
import { cancelKind, cancelarHorasEn, faltanMenos, fueraDelPaquete, movidaDespues, pickPackage, type PackageView } from './decide';
import { acomodarFila } from './fila';
import { notices } from './notices';
import { closeOwnEntries, expireDueOffers, offerFreePlaces, reformerForStudent, retryOffers, settleDueOffers } from './offers';
import { getBookingRules } from './rules';
import { studioDate } from './time';

/**
 * Lo de `book`, más de qué paquete salió la clase nueva comparado con el de la que dejó: el mismo, uno que empieza
 * después (el de la fila: «Se toma de tu siguiente paquete.») u otro (uno que empezó antes).
 */
export type MoveResult = BookResult & { paquete: 'mismo' | 'siguiente' | 'otro' };

/**
 * De qué paquete sale la clase nueva comparado con el de la que deja (`MoveResult['paquete']`). `oldStartsOn` es el inicio
 * del de la vieja ya con la fila acomodada al soltarla: si el nuevo empieza después, es «siguiente»; si no, «otro».
 */
function paqueteDelCambio(nuevo: Pick<PackageView, 'id' | 'startsOn'>, oldId: string, oldStartsOn: string): MoveResult['paquete'] {
  if (nuevo.id === oldId) return 'mismo';
  return nuevo.startsOn > oldStartsOn ? 'siguiente' : 'otro';
}

/**
 * Marcada como que llegó y sin que el estudio haya movido la clase: ya no se cambia (decisión del usuario del 2026-12-08).
 * Al equipo le llega `YA_LLEGO_CAMBIAR`; `loadCambio` y la ficha no lo ofrecen.
 */
export const YA_LLEGASTE_CAMBIAR = 'Ya te marcaron como que llegaste: esta clase ya no se puede cambiar.';

/**
 * Cambiar una reserva a otra clase (regla 5, cambiada el 2026-12-04), en un solo paso: o se sueltan y se toman las dos,
 * o ninguna. Solo si para la clase que deja faltan al menos las horas de cancelar. Es cancelar a tiempo y reservar:
 * la vieja regresa a su paquete y la nueva se toma del paquete que toque, como al reservar (regla 1), el de la fila
 * incluido. Si ninguno sirve, se lanza el porqué (`fueraDelPaquete`) y la transacción se deshace entera.
 * Si en la clase nueva ya se le apartó un reformer, se queda con ese (salvo que pida otro).
 * Si la cambia el equipo, el aviso dice «El estudio cambió tu reserva» (casos de Fable del panel, 2). `alGuardar` corre al
 * final, en la misma transacción y con las dos clases bloqueadas: ahí el panel escribe la bitácora.
 */
export async function moveBooking(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string },
  now: Date,
  alGuardar?: (tx: Tx, r: { from: ClassRow; to: ClassRow; bookingId: string }) => Promise<void>,
): Promise<MoveResult> {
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
      const movida = movidaDespues(from, old);
      const kind = cancelKind(from.startsAt, now, rules, movida);
      if (kind === 'ya_empezo') throw new UserFacingError('Esta clase ya empezó.');
      // Marcada como que llegó, solo se cambia si el estudio movió esa clase después de que reservó; si no, ni a tiempo
      // (decisión del usuario del 2026-12-08). Antes que la regla de horas: ese es el porqué.
      if (old.attendance === 'llego' && !movida) throw new UserFacingError(YA_LLEGASTE_CAMBIAR);
      if (kind !== 'a_tiempo') {
        throw new UserFacingError(`${faltanMenos(cancelarHorasEn(rules, now))} para tu clase, así que ya no se puede cambiar.`);
      }
      // El equipo la cambia también a un día que ella todavía no ve (regla 6 del 2026-12-07); ella, solo a uno que ve.
      assertBookable(to, now, rules, await diasAbiertos(tx, to.localDate), { equipo: actor.kind === 'equipo' });
      await assertNotBooked(tx, input.studentId, to.id);
      const chosen = await reformerForStudent(tx, to.id, input.studentId, input.reformerId, now);
      // Regla 5: la vieja regresa a su paquete y la fila se acomoda, como al cancelar a tiempo.
      const antes = await loadPackages(tx, input.studentId);
      const oldPkg = antes.find((p) => p.id === old.packageId);
      if (!oldPkg) throw new UserFacingError('No encontramos esa reserva.');
      const today = studioDate(now);
      await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now, ...SIN_MARCA }).where(eq(booking.id, old.id));
      await addMovement(tx, actor, { pkg: oldPkg, studentId: input.studentId, delta: 1, reason: 'cambio', bookingId: old.id });
      await acomodarFila(tx, input.studentId, today);
      // La nueva se toma del paquete que toque, como al reservar. La vieja ya está cancelada: no cuenta para el tope del
      // Ilimitado. Si ninguno sirve, el error deshace todo lo de arriba.
      const packages = await loadPackages(tx, input.studentId);
      const thatDay = await usedThatDay(tx, input.studentId, to.localDate, rules);
      const pkg = pickPackage(packages, to.localDate, thatDay, rules);
      if (!pkg) throw new UserFacingError(fueraDelPaquete(packages, to.localDate, thatDay, rules, today) ?? 'Esa clase queda fuera de tu paquete. Elige otra fecha.');
      const paquete = paqueteDelCambio(pkg, oldPkg.id, packages.find((p) => p.id === oldPkg.id)?.startsOn ?? oldPkg.startsOn);
      const result = await insertBooking(tx, actor, { studentId: input.studentId, cls: to, reformer: chosen, pkg, reason: 'cambio', rules, now });
      // «El estudio cambió tu reserva»; si la cambió ella, nada (G4: ya está en Mis clases).
      if (actor.kind !== 'alumna') await notifyStudent(tx, input.studentId, notices.reservaCambiada(result.bookingId, await classLabel(tx, to), chosen.number, now));
      // Si estaba en la fila de la clase nueva, sale de ella. Si tenía apartado otro reformer, ese queda libre para la
      // fila; si se quedó con el mismo, no se liberó nada (para todas, no se vuelve a avisar).
      const held = await closeOwnEntries(tx, input.studentId, to.id, now);
      if (held) await (held === chosen.id ? retryOffers : offerFreePlaces)(tx, to, rules, now);
      // Si tenía un lugar apartado mientras pagaba en la clase nueva, ya no lo necesita (spec 3b §5.8).
      await soltarPorReservaTx(tx, input.studentId, to.id, chosen.id, now);
      // El lugar que deja en la otra clase se le ofrece a su lista de espera (regla 7), después de vencer
      // las ofertas de esa clase que ya pasaron de su hora.
      await expireDueOffers(tx, from, rules, now);
      await offerFreePlaces(tx, from, rules, now);
      await alGuardar?.(tx, { from, to, bookingId: result.bookingId });
      return { ...result, paquete };
    },
    { placeTaken: true },
  );
}
