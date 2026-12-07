import { and, eq, inArray } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import {
  HOLDING,
  NoCreditError,
  addMovement,
  assertActsFor,
  availablePackage,
  classLabel,
  inBookingTx,
  loadPackages,
  lockClass,
  lockStudent,
  notifyStudent,
  type BookingActor,
  type ClassRow,
} from './core';
import { bookingWindow, pocasQuedan, type PackageView } from './decide';
import { acomodarFila } from './fila';
import { notices } from './notices';
import { closeOwnEntries, expireDueOffers, offerFreePlaces, reformerForStudent, retryOffers, settleDueOffers } from './offers';
import { getBookingRules, type BookingRules } from './rules';
import { studioDate } from './time';

export type BookResult = { bookingId: string; reformerId: string; reformerNumber: number; packageId: string };

/** La clase sigue en pie y dentro de su ventana para reservar (regla 3). */
export function assertBookable(cls: Pick<ClassRow, 'status' | 'startsAt'>, now: Date, rules: BookingRules) {
  if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
  const window = bookingWindow(cls.startsAt, now, rules);
  if (window === 'cerrada') {
    // Con `cierraMinutos` la reserva se cierra un rato antes de que empiece la clase.
    throw new UserFacingError(now.getTime() >= cls.startsAt.getTime() ? 'Esta clase ya empezó.' : 'Ya no se puede reservar esta clase.');
  }
  if (window === 'aun_no') throw new UserFacingError(`Esta clase se abre ${rules.abreDias} ${rules.abreDias === 1 ? 'día' : 'días'} antes.`);
}

/** La alumna todavía no tiene lugar en esa clase. */
export async function assertNotBooked(tx: Tx, studentId: string, classId: string) {
  const mine = await tx
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), inArray(booking.status, HOLDING)));
  if (mine.length > 0) throw new UserFacingError('Ya tienes lugar en esta clase.');
}

/**
 * Escribe la reserva y su movimiento. Con la clase y la alumna ya bloqueadas.
 * La hora de la reserva es `now` (de ella depende el recordatorio).
 * Al reservar (no al cambiar de clase) avisa «Te quedan pocas clases» cuando la suma de las clases de todos sus paquetes
 * de clases vigentes (el que usa y los de la fila, como el saldo del menú) queda en pocas clases o menos (regla 13,
 * `pocasQuedan`). Sale una vez cada vez que la suma baja: la clave es la de su último paquete. Sin clases restantes no
 * avisa, y con un Ilimitado vigente tampoco.
 * Después acomoda la fila (regla 1): `book`, `acceptOffer` y `moveBooking` pasan todas por aquí.
 */
export async function insertBooking(
  tx: Tx,
  actor: BookingActor,
  p: { studentId: string; cls: ClassRow; reformer: { id: string; number: number }; pkg: PackageView; reason: 'reserva' | 'cambio'; rules: BookingRules; now: Date },
): Promise<BookResult> {
  const [row] = await tx
    .insert(booking)
    .values({ studentId: p.studentId, classId: p.cls.id, reformerId: p.reformer.id, packageId: p.pkg.id, createdAt: p.now, updatedAt: p.now })
    .returning({ id: booking.id });
  await addMovement(tx, actor, { pkg: p.pkg, studentId: p.studentId, delta: -1, reason: p.reason, bookingId: row.id });
  // Regla 1: si con esta se le acabaron las clases, el de la fila empieza hoy; si es una clase del de la fila, puede moverlo.
  await acomodarFila(tx, p.studentId, studioDate(p.now));
  // «Te quedan pocas clases» con la suma de todos sus paquetes vigentes (decidido por el usuario el 2026-12-04,
  // `pocasQuedan`); la clave es la de su último paquete, así sale una vez cada vez que baja.
  if (p.reason === 'reserva') {
    const pocas = pocasQuedan(await loadPackages(tx, p.studentId), studioDate(p.now));
    if (pocas && pocas.quedan <= p.rules.pocasClases) await notifyStudent(tx, p.studentId, notices.pocasClases(pocas.packageId, pocas.quedan));
  }
  return { bookingId: row.id, reformerId: p.reformer.id, reformerNumber: p.reformer.number, packageId: p.pkg.id };
}

/**
 * Reservar un lugar. Sin `reformerId` aparta el sugerido. `alGuardar` corre al final, en la misma transacción y con la
 * clase bloqueada: ahí el panel escribe la bitácora cuando reserva el equipo (casos de Fable del panel, 2).
 */
export async function book(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; classId: string; reformerId?: string },
  now: Date,
  alGuardar?: (tx: Tx, r: { cls: ClassRow; bookingId: string }) => Promise<void>,
): Promise<BookResult> {
  assertActsFor(actor, input.studentId, 'No encontramos tu cuenta.');
  await settleDueOffers(db, input.classId, now);
  return inBookingTx(
    db,
    async (tx) => {
      const rules = await getBookingRules(tx);
      const cls = await lockClass(tx, input.classId);
      // Una oferta vencida no aparta su reformer, aunque el reloj todavía no haya pasado.
      await expireDueOffers(tx, cls, rules, now);
      assertBookable(cls, now, rules);
      await lockStudent(tx, input.studentId);
      await assertNotBooked(tx, input.studentId, cls.id);
      const chosen = await reformerForStudent(tx, cls.id, input.studentId, input.reformerId, now);
      const pkg = await availablePackage(tx, input.studentId, cls.localDate, rules);
      if (!pkg) throw new NoCreditError();
      const result = await insertBooking(tx, actor, { studentId: input.studentId, cls, reformer: chosen, pkg, reason: 'reserva', rules, now });
      await notifyStudent(tx, input.studentId, notices.reservaHecha(result.bookingId, await classLabel(tx, cls), chosen.number));
      // Si estaba en la fila de esta clase, sale de ella. Si tenía apartado otro reformer, ese queda libre para la fila;
      // si reservó el mismo, no se liberó nada (para todas, no se vuelve a avisar).
      const held = await closeOwnEntries(tx, input.studentId, cls.id, now);
      if (held) await (held === chosen.id ? retryOffers : offerFreePlaces)(tx, cls, rules, now);
      await alGuardar?.(tx, { cls, bookingId: result.bookingId });
      return result;
    },
    { placeTaken: true },
  );
}
