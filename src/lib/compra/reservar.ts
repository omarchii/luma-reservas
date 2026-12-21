import { and, asc, eq } from 'drizzle-orm';
import type { Tx } from '@/db';
import { booking, classSession, reformer, sale, saleLine, student } from '@/db/schema';
import { assertBookable, assertNotBooked, insertBooking } from '@/lib/booking/book';
import { ClassFullError, PlaceTakenError, availablePackage, classLabel, lockClass, notifyStudent } from '@/lib/booking/core';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { closeOwnEntries, expireDueOffers, offerFreePlaces, reformerForStudent, retryOffers } from '@/lib/booking/offers';
import { notices, type Notice } from '@/lib/booking/notices';
import { getBookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { cerrarLugarTx, lugarDeVenta, usarLugarTx } from './lugar';

/*
 * La reserva al pagar (spec 3b §6.2 a §6.4): la clase que la alumna apartó se reserva en la misma transacción que entrega
 * su paquete. Nunca deshace el cobro ni el paquete: si no se puede, solo dice por qué. Devuelve claves, nunca textos.
 */

export type PorQueNoReservo = 'sin_lugar' | 'clase_no_abierta' | 'clase_movida' | 'ya_tenia' | 'cuenta_inactiva' | 'sin_paquete' | 'pago_tarde' | 'sin_clase' | 'sin_apartado';
export type ResultadoReserva = { reservada: true; bookingId: string } | { reservada: false; porque: PorQueNoReservo; perdioLugar: boolean };

/**
 * Perdió el lugar: pagó mientras el lugar seguía apartado y la reserva no se pudo. Es la regla de `perdioATiempo` en
 * `estadoDeCompra` (G2, decisión 3 de la sesión): el lugar terminó `vencido` y el cobro es de antes de su cierre o del
 * mismo instante. Así el aviso `compra_sin_lugar` sale justo cuando la pantalla dice «Pagada, perdió el lugar». Un lugar
 * `soltado` (por el estudio, por otra compra o porque reservó aparte) no cuenta: la pantalla dice «clase pendiente».
 */
const pagoAntesDelCierre = (paidAt: Date, closedAt: Date) => paidAt.getTime() <= closedAt.getTime();

/** Una guarda de programa dentro del punto de guardado de la reserva: deshace solo la reserva, nunca la entrega. */
class GuardaDeLaReserva extends Error {}

/**
 * Decisión 12 de la sesión (revisión de N1, hallazgo 3): si una guarda de programa falla, no se reserva y la entrega sigue
 * como `sin_apartado`; el cobro ya está confirmado y nunca se deshace. Queda un `console.error` solo con ids, nunca datos de
 * la alumna. No debería pasar nunca (`class_id` es fijo y hay un solo lugar apartado por alumna).
 */
function sinReservaPorGuarda(motivo: string, ids: { saleId: string; holdId: string }): ResultadoReserva {
  console.error(`[compra] reserva al pagar sin hacer: ${motivo}`, ids);
  return { reservada: false, porque: 'sin_apartado', perdioLugar: false };
}

/**
 * Spec 3b, §6.2 y §6.3: reserva la clase de una venta en línea recién pagada, en la transacción de la entrega, con el
 * paquete ya entregado. Va con la clase de la venta ya bloqueada por quien la llama y luego la alumna (spec 3 §9): aquí se
 * vuelve a pedir la clase (el mismo candado, no espera), y `usarLugarTx` y `cerrarLugarTx` también. Es lo mismo que
 * `bookTx`, sin sus candados y sin contar su propio lugar como ocupado; no manda «Reservaste» (contrato N1, 13): lo
 * manda `avisarCompraTx`: «Reserva confirmada» siempre que reserva (sola si se confirmó a tiempo, con «Tu pago quedó» si fue
 * tarde; R21 y R23, T7b). Si reserva, cierra sus entradas de la lista de espera de esa clase (§6.4). Si ya tenía reserva en esa clase (la hizo
 * recepción mientras pagaba), es `ya_tenia` aunque la clase ya no esté abierta (revisión de N1, hallazgo 2). Las guardas de
 * programa no deshacen la entrega (decisión 12): la reserva va en un punto de guardado.
 *
 * Según el último lugar de la venta (tabla «Lugar · Cuándo se cobró»):
 * - `apartado`: se reserva en ese reformer y pasa a `usado`. Si no se puede, el lugar se cierra y su reformer va a la fila
 *   (`vencido` por tiempo, o `soltado` por `reservo_aparte` si ya tenía reserva en esa clase).
 * - `vencido` y el cobro es de antes de su cierre: pagó a tiempo y la noticia llegó tarde; se intenta, de preferencia en su
 *   reformer. El lugar se queda `vencido` (el CHECK de `usado` pide el cierre vacío): la pantalla lo sabe por la reserva.
 * - `vencido` con el cobro después de su cierre (`pago_tarde`), `soltado` o sin lugar (`sin_apartado`): solo el paquete.
 *
 * Nunca a una hora que no aceptó (spec 3b §5.7; Fable 2 de F1): si la clase ya no empieza a la hora que ella vio al apartar
 * (`class_starts_at`), es `clase_movida` y solo el paquete, sin «perdió el lugar»: lo mismo que cuando el estudio la mueve
 * con el lugar apartado (lo suelta con `clase_movida` y la entrega da `sin_apartado`). Pasa si el lugar ya había vencido
 * cuando la movieron; con el lugar apartado, mover la clase ya lo soltó.
 */
export async function reservarAlPagarTx(tx: Tx, input: { saleId: string; studentId: string; paidAt: Date }, now: Date): Promise<ResultadoReserva> {
  const [venta] = await tx.select({ classId: sale.classId }).from(sale).where(eq(sale.id, input.saleId));
  if (!venta?.classId) return { reservada: false, porque: 'sin_clase', perdioLugar: false };
  const hold = await lugarDeVenta(tx, input.saleId);
  if (!hold || hold.status === 'soltado') return { reservada: false, porque: 'sin_apartado', perdioLugar: false };
  if (hold.status === 'usado') return { reservada: false, porque: 'ya_tenia', perdioLugar: false };
  // `usarLugarTx` no comprueba clase ni alumna (L1): el lugar es de esta venta, y tiene que ser de su clase y de ella. Si no,
  // es un error de programa (y quien llama bloqueó otra clase: el orden de candados no se cumpliría): no se toca nada más.
  if (hold.classId !== venta.classId || hold.studentId !== input.studentId) {
    return sinReservaPorGuarda('el lugar apartado no es de la clase ni de la alumna de su venta', { saleId: input.saleId, holdId: hold.id });
  }
  if (hold.status === 'vencido' && !pagoAntesDelCierre(input.paidAt, hold.closedAt!)) return { reservada: false, porque: 'pago_tarde', perdioLugar: false };
  const apartado = hold.status === 'apartado';

  const noSe = async (porque: PorQueNoReservo): Promise<ResultadoReserva> => {
    if (porque === 'clase_movida') {
      // Como «Mover una clase» (`moveClassInTx`): soltado y sin ofrecer (los lugares libres los ofrece el reloj).
      if (apartado) await cerrarLugarTx(tx, hold.id, { status: 'soltado', reason: 'clase_movida', ofrecer: false }, now);
      return { reservada: false, porque, perdioLugar: false };
    }
    if (porque === 'ya_tenia') {
      if (apartado) await cerrarLugarTx(tx, hold.id, { status: 'soltado', reason: 'reservo_aparte', ofrecer: true }, now);
      return { reservada: false, porque, perdioLugar: false };
    }
    if (apartado) {
      await cerrarLugarTx(tx, hold.id, { status: 'vencido', reason: 'tiempo', ofrecer: true }, now);
      return { reservada: false, porque, perdioLugar: pagoAntesDelCierre(input.paidAt, now) };
    }
    return { reservada: false, porque, perdioLugar: true }; // `vencido` y pagó antes de su cierre (revisado arriba)
  };

  const [alumna] = await tx.select({ active: student.active }).from(student).where(eq(student.id, input.studentId));
  if (!alumna?.active) return noSe('cuenta_inactiva');

  const rules = await getBookingRules(tx);
  const cls = await lockClass(tx, hold.classId); // ya la tiene quien llama: volver a pedirla no espera
  // Una oferta vencida no aparta su reformer, aunque el reloj todavía no haya pasado (como `bookTx`).
  await expireDueOffers(tx, cls, rules, now);
  // Primero si ya tiene reserva (la alumna ya está bloqueada): si recepción se la hizo mientras pagaba, es `ya_tenia` aunque
  // la clase ya haya cerrado su reserva o empezado, igual que con la clase abierta (revisión de N1, hallazgo 2). Al revés,
  // salía `clase_no_abierta` con «perdió el lugar» mientras la pantalla enseña la compra con reserva (`tieneReserva`, G2).
  try {
    await assertNotBooked(tx, input.studentId, cls.id);
  } catch (e) {
    if (e instanceof UserFacingError) return noSe('ya_tenia');
    throw e;
  }
  // Después de `ya_tenia` (una reserva suya en esa clase, a la hora nueva, dice más) y antes de mirar si está abierta.
  if (cls.startsAt.getTime() !== hold.classStartsAt.getTime()) return noSe('clase_movida');
  try {
    assertBookable(cls, now, rules, await diasAbiertos(tx, cls.localDate));
  } catch (e) {
    if (e instanceof UserFacingError) return noSe('clase_no_abierta');
    throw e;
  }

  let elegido: { id: string; number: number };
  try {
    // Con su lugar apartado, `heldReformer` se lo da a ella (su apartado no cuenta como ocupado para ella; L1). Con el lugar
    // ya vencido, su reformer si sigue libre, y si no, el sugerido.
    elegido = await reformerForStudent(tx, cls.id, input.studentId, hold.reformerId, now).catch((e: unknown) => {
      if (!apartado && e instanceof PlaceTakenError) return reformerForStudent(tx, cls.id, input.studentId, undefined, now);
      throw e;
    });
  } catch (e) {
    if (e instanceof ClassFullError || e instanceof PlaceTakenError) return noSe('sin_lugar');
    throw e;
  }
  const pkg = await availablePackage(tx, input.studentId, cls.localDate, rules);
  if (!pkg) return noSe('sin_paquete');

  const actor = { kind: 'alumna', id: input.studentId } as const;
  // Punto de guardado (decisión 12): la reserva, el lugar usado y la lista de espera; si una guarda falla, se deshace solo
  // esto. Un error de otro tipo sigue deshaciendo toda la transacción, como antes.
  try {
    return await tx.transaction(async (sp) => {
      const r = await insertBooking(sp, actor, { studentId: input.studentId, cls, reformer: elegido, pkg, reason: 'reserva', rules, now, avisar: true });
      if (apartado) {
        // `usarLugarTx` no revisa que la reserva sea la del lugar (L1): misma alumna, misma clase y mismo reformer. Con el
        // lugar apartado, `reformerForStudent` da su reformer o lanza; si no coincide, es un error de programa.
        if (r.reformerId !== hold.reformerId || cls.id !== hold.classId || input.studentId !== hold.studentId) {
          throw new GuardaDeLaReserva('la reserva no coincide con el lugar apartado (alumna, clase o reformer)');
        }
        await usarLugarTx(sp, hold.id, r.bookingId, now);
      }
      // §6.4: `insertBooking` no la saca de la fila; igual que `bookTx`, se cierran sus entradas («esperando» u «ofrecida»)
      // de la lista de espera de esa clase y, si tenía un lugar ofrecido que no es el que reservó, se vuelve a ofrecer.
      const ofrecido = await closeOwnEntries(sp, input.studentId, cls.id, now);
      if (ofrecido) await (ofrecido === elegido.id ? retryOffers : offerFreePlaces)(sp, cls, rules, now);
      return { reservada: true, bookingId: r.bookingId } as const;
    });
  } catch (e) {
    if (e instanceof GuardaDeLaReserva) return sinReservaPorGuarda(e.message, { saleId: input.saleId, holdId: hold.id });
    throw e;
  }
}

/**
 * Pasado esto desde el cobro, la confirmación ya no la vio en pantalla (§6.7, `compra_lista`). No es `AVISO_TARDA_MS` (G2,
 * la pantalla), aunque hoy valgan lo mismo: si una cambia, la otra no.
 */
export const LISTA_TARDE_MS = 120_000;
/** `reserva_hecha`: confirmada a tiempo con la clase reservada; solo «Reserva confirmada» (R21). */
export type AvisoCompra = 'compra_lista' | 'compra_sin_lugar' | 'compra_sin_entregar' | 'reserva_hecha';

/** Spec 3b, §6.7: cuál de los tres avisos le toca, o ninguno. Con la cuenta desactivada, ninguno (§6.5). */
export function avisoDeCompra(
  e: { sinEntregar: number; reserva: ResultadoReserva | null; ventaCerrada: boolean; pagadoEn: Date; cuentaActiva: boolean },
  now: Date,
): AvisoCompra | null {
  if (!e.cuentaActiva) return null;
  if (e.sinEntregar > 0) return 'compra_sin_entregar';
  if (e.reserva && !e.reserva.reservada && e.reserva.perdioLugar) return 'compra_sin_lugar';
  if (e.ventaCerrada || now.getTime() - e.pagadoEn.getTime() > LISTA_TARDE_MS) return 'compra_lista';
  // R21: a tiempo y con la clase reservada, «Reserva confirmada» sola (si cerró la app, sabe que su clase quedó).
  if (e.reserva?.reservada) return 'reserva_hecha';
  return null;
}

/** Los avisos de la compra (decisión 9 del plan del 3b): encendidos con sus textos (H6, T7b del plan de las pantallas). */
export const AVISOS_COMPRA_LISTOS = true as boolean;

/**
 * Deja en su bandeja el aviso de la compra que eligió `avisoDeCompra` (spec 3b §6.7), con `notifyStudent`, en la transacción
 * del cobro confirmado (`cobroPagadoTx`). Devuelve true si lo puso.
 *
 * Dinero: nunca suponer. Los tres dicen que el pago pasó: solo salen si la venta, leída aquí en la misma transacción, es de
 * esa alumna y ya está `pagada` en la base. Uno por venta (la clave es la venta): un reintento del aviso de la pasarela o del
 * reloj no deja otro, ni de otro tipo (`cobroPagadoTx` ya ignora el mismo cobro; esto es la segunda red).
 *
 * «Reserva confirmada» (`notices.reservaHecha`, el aviso de reserva que ya existe) sale siempre que la compra dejó su clase
 * reservada (`bookingId`; R21, 2026-12-20): sola si se confirmó a tiempo (`reserva_hecha`) y, si se confirmó tarde, además de
 * «Tu pago quedó», que queda arriba en la bandeja (hora real). La reserva al pagar no avisa por otro camino (`insertBooking`,
 * no `bookTx`), y su clave es la de la reserva (`reserva:<id>`): no se repite aunque el aviso del cobro se procese dos veces.
 */
export async function avisarCompraTx(tx: Tx, a: { studentId: string; saleId: string; cual: AvisoCompra; bookingId?: string }): Promise<boolean> {
  if (!AVISOS_COMPRA_LISTOS) return false;
  const [venta] = await tx.select({ status: sale.status, studentId: sale.studentId }).from(sale).where(eq(sale.id, a.saleId));
  if (!venta || venta.studentId !== a.studentId || venta.status !== 'pagada') return false;
  let n: Notice;
  switch (a.cual) {
    case 'compra_lista': {
      const [linea] = await tx.select({ classes: saleLine.classes }).from(saleLine).where(eq(saleLine.saleId, a.saleId)).orderBy(asc(saleLine.position)).limit(1);
      n = notices.compraLista(a.saleId, linea?.classes ?? null);
      break;
    }
    case 'compra_sin_lugar':
      n = notices.compraSinLugar(a.saleId);
      break;
    case 'compra_sin_entregar':
      n = notices.compraSinEntregar(a.saleId);
      break;
    case 'reserva_hecha':
      return a.bookingId ? avisarReservaTx(tx, a.studentId, a.bookingId) : false;
  }
  // Si salen los dos (confirmada tarde), «Tu pago quedó» lleva la hora real de la base (`clock_timestamp()`) y «Reserva confirmada», la del inicio
  // de la transacción: la primera es siempre posterior, y la bandeja (`createdAt desc, id desc`) la pone arriba sin
  // depender del id, que es aleatorio.
  const puesto = await notifyStudent(tx, a.studentId, n, { horaReal: a.cual === 'compra_lista' && !!a.bookingId });
  if (puesto && a.cual === 'compra_lista' && a.bookingId) await avisarReservaTx(tx, a.studentId, a.bookingId);
  return puesto;
}

/** «Reserva confirmada» de la reserva que hizo la compra: solo si sigue en pie y es suya. */
async function avisarReservaTx(tx: Tx, studentId: string, bookingId: string): Promise<boolean> {
  const [b] = await tx
    .select({ localDate: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId, reformerNumber: reformer.number })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId), eq(booking.status, 'reservada')));
  return b ? notifyStudent(tx, studentId, notices.reservaHecha(bookingId, await classLabel(tx, b), b.reformerNumber)) : false;
}
