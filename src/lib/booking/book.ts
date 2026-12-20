import { and, eq, inArray } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking } from '@/db/schema';
import { soltarPorReservaTx } from '@/lib/compra/lugar';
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
import { diasAbiertos } from './dias-abiertos';
import { acomodarFila } from './fila';
import { notices } from './notices';
import { closeOwnEntries, expireDueOffers, offerFreePlaces, reformerForStudent, retryOffers, settleDueOffers } from './offers';
import { getBookingRules, type BookingRules } from './rules';
import { studioDate } from './time';

export type BookResult = { bookingId: string; reformerId: string; reformerNumber: number; packageId: string };

/**
 * La clase sigue en pie y dentro de su ventana para reservar (regla 3, con los días que el equipo abrió antes: `abiertos`,
 * de `diasAbiertos`, leídos con la clase ya bloqueada) o la clase abierta sola (`abiertaSolaAt`, leída de la misma fila
 * bloqueada: «¿Cerrar esta clase?» la bloquea antes de vaciarla). Con `equipo` (el equipo reserva o cambia por ella)
 * vale también un día que la alumna todavía no ve (regla 6 del usuario, 2026-12-07); lo cerrado sigue cerrado. Con
 * `llegada` (el equipo recibe a quien llegó sin reserva, plan de Alumnas del panel, decisión 3) se puede aunque ya se haya
 * cerrado la reserva o haya empezado, hasta que termina la clase y mientras el reloj no la haya cerrado (`closedAt`): una
 * reserva en una clase cerrada gastaría una clase y nunca pasaría a `tomada` ni a `falta`. `closedAt` es opcional en el
 * tipo porque la alumna no lo lee (`CLASE_PARA_ALUMNA`); la llegada siempre pasa la fila entera de `lockClass`, que lo trae.
 */
export function assertBookable(
  cls: Pick<ClassRow, 'status' | 'startsAt' | 'durationMinutes' | 'abiertaSolaAt'> & Partial<Pick<ClassRow, 'closedAt'>>,
  now: Date,
  rules: BookingRules,
  abiertos: ReadonlySet<string>,
  opts: { llegada?: boolean; equipo?: boolean } = {},
) {
  if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
  // Su día, o la clase abierta sola (F1): de un día que no ve, solo esa.
  const window = bookingWindow(cls.startsAt, now, rules, abiertos, cls.abiertaSolaAt !== null);
  if (window === 'cerrada') {
    if (opts.llegada) {
      if (cls.closedAt || now.getTime() >= cls.startsAt.getTime() + cls.durationMinutes * 60_000) throw new UserFacingError('Esta clase ya terminó.');
      return;
    }
    // Con `cierraMinutos` la reserva se cierra un rato antes de que empiece la clase.
    throw new UserFacingError(now.getTime() >= cls.startsAt.getTime() ? 'Esta clase ya empezó.' : 'Ya no se puede reservar esta clase.');
  }
  if (window === 'aun_no' && !opts.equipo) throw new UserFacingError(`Esta clase se abre ${rules.abreDias} ${rules.abreDias === 1 ? 'día' : 'días'} antes.`);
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
  p: { studentId: string; cls: ClassRow; reformer: { id: string; number: number }; pkg: PackageView; reason: 'reserva' | 'cambio'; rules: BookingRules; now: Date; avisar?: boolean },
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
  if (p.reason === 'reserva' && p.avisar !== false) {
    const pocas = pocasQuedan(await loadPackages(tx, p.studentId), studioDate(p.now));
    if (pocas && pocas.quedan <= p.rules.pocasClases) await notifyStudent(tx, p.studentId, notices.pocasClases(pocas.packageId, pocas.quedan));
  }
  return { bookingId: row.id, reformerId: p.reformer.id, reformerNumber: p.reformer.number, packageId: p.pkg.id };
}

/**
 * Reservar dentro de una transacción ya abierta (los caminos del panel que guardan todo al final: alta, venta y reserva).
 * Bloquea la clase y luego a la alumna, como siempre; quien llama y ya bloqueó la clase puede volver a pedirla (mismo
 * candado). Lo que hace `settleDueOffers` va antes, fuera de la transacción: lo hace quien llama.
 * Con `avisar: false` no encola «reserva hecha» ni «pocas clases» (quien llegó sin reserva ya está en el estudio; decidido
 * por el usuario el 2026-12-07, pregunta 7). Los demás usos avisan como siempre. Si la reserva es de ella, «reserva hecha» no va nunca (G4).
 */
export async function bookTx(
  tx: Tx,
  actor: BookingActor,
  input: { studentId: string; classId: string; reformerId?: string },
  now: Date,
  opts: { llegada?: boolean; avisar?: boolean } = {},
): Promise<BookResult & { cls: ClassRow }> {
  assertActsFor(actor, input.studentId, 'No encontramos tu cuenta.');
  const avisar = opts.avisar !== false;
  const rules = await getBookingRules(tx);
  const cls = await lockClass(tx, input.classId);
  // Una oferta vencida no aparta su reformer, aunque el reloj todavía no haya pasado.
  await expireDueOffers(tx, cls, rules, now);
  // Los días abiertos, con la clase ya bloqueada (la carrera con «Deshacer» de la semana).
  assertBookable(cls, now, rules, await diasAbiertos(tx, cls.localDate), { llegada: opts.llegada, equipo: actor.kind === 'equipo' });
  await lockStudent(tx, input.studentId);
  await assertNotBooked(tx, input.studentId, cls.id);
  const chosen = await reformerForStudent(tx, cls.id, input.studentId, input.reformerId, now);
  const pkg = await availablePackage(tx, input.studentId, cls.localDate, rules);
  if (!pkg) throw new NoCreditError();
  const result = await insertBooking(tx, actor, { studentId: input.studentId, cls, reformer: chosen, pkg, reason: 'reserva', rules, now, avisar });
  // Lo que reserva ella ya está en Mis clases (G4): el aviso solo si reserva el estudio por ella.
  if (avisar && actor.kind !== 'alumna') await notifyStudent(tx, input.studentId, notices.reservaHecha(result.bookingId, await classLabel(tx, cls), chosen.number));
  // Si estaba en la fila de esta clase, sale de ella. Si tenía apartado otro reformer, ese queda libre para la fila;
  // si reservó el mismo, no se liberó nada (para todas, no se vuelve a avisar).
  const held = await closeOwnEntries(tx, input.studentId, cls.id, now);
  if (held) await (held === chosen.id ? retryOffers : offerFreePlaces)(tx, cls, rules, now);
  // Si tenía un lugar apartado mientras pagaba en línea, ya no lo necesita (spec 3b §5.8). Una oferta viva y un lugar
  // apartado no se juntan en una clase (no se aparta con oferta viva), así que solo uno de los dos ofrece.
  await soltarPorReservaTx(tx, input.studentId, cls.id, chosen.id, now);
  return { ...result, cls };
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
      const { cls, ...result } = await bookTx(tx, actor, input, now);
      await alGuardar?.(tx, { cls, bookingId: result.bookingId });
      return result;
    },
    { placeTaken: true },
  );
}
