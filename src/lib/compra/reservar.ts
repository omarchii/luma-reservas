import { eq } from 'drizzle-orm';
import type { Tx } from '@/db';
import { sale, student } from '@/db/schema';
import { assertBookable, assertNotBooked, insertBooking } from '@/lib/booking/book';
import { ClassFullError, PlaceTakenError, availablePackage, lockClass } from '@/lib/booking/core';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { closeOwnEntries, expireDueOffers, offerFreePlaces, reformerForStudent, retryOffers } from '@/lib/booking/offers';
import { getBookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { cerrarLugarTx, lugarDeVenta, usarLugarTx } from './lugar';

/*
 * La reserva al pagar (spec 3b §6.2 a §6.4): la clase que la alumna apartó se reserva en la misma transacción que entrega
 * su paquete. Nunca deshace el cobro ni el paquete: si no se puede, solo dice por qué. Devuelve claves, nunca textos.
 */

export type PorQueNoReservo = 'sin_lugar' | 'clase_no_abierta' | 'ya_tenia' | 'cuenta_inactiva' | 'sin_paquete' | 'pago_tarde' | 'sin_clase' | 'sin_apartado';
export type ResultadoReserva = { reservada: true; bookingId: string } | { reservada: false; porque: PorQueNoReservo; perdioLugar: boolean };

/**
 * Perdió el lugar: pagó mientras el lugar seguía apartado y la reserva no se pudo. Es la regla de `perdioATiempo` en
 * `estadoDeCompra` (G2, decisión 3 de la sesión): el lugar terminó `vencido` y el cobro es de antes de su cierre o del
 * mismo instante. Así el aviso `compra_sin_lugar` sale justo cuando la pantalla dice «Pagada, perdió el lugar». Un lugar
 * `soltado` (por el estudio, por otra compra o porque reservó aparte) no cuenta: la pantalla dice «clase pendiente».
 */
const pagoAntesDelCierre = (paidAt: Date, closedAt: Date) => paidAt.getTime() <= closedAt.getTime();

/**
 * Spec 3b, §6.2 y §6.3: reserva la clase de una venta en línea recién pagada, en la transacción de la entrega, con el
 * paquete ya entregado. Va con la clase de la venta ya bloqueada por quien la llama y luego la alumna (spec 3 §9): aquí se
 * vuelve a pedir la clase (el mismo candado, no espera), y `usarLugarTx` y `cerrarLugarTx` también. Es lo mismo que
 * `bookTx`, sin sus candados y sin contar su propio lugar como ocupado; no manda «Reservaste» (contrato N1, 13: lo decide
 * H6). Si reserva, cierra sus entradas de la lista de espera de esa clase (§6.4).
 *
 * Según el último lugar de la venta (tabla «Lugar · Cuándo se cobró»):
 * - `apartado`: se reserva en ese reformer y pasa a `usado`. Si no se puede, el lugar se cierra y su reformer va a la fila
 *   (`vencido` por tiempo, o `soltado` por `reservo_aparte` si ya tenía reserva en esa clase).
 * - `vencido` y el cobro es de antes de su cierre: pagó a tiempo y la noticia llegó tarde; se intenta, de preferencia en su
 *   reformer. El lugar se queda `vencido` (el CHECK de `usado` pide el cierre vacío): la pantalla lo sabe por la reserva.
 * - `vencido` con el cobro después de su cierre (`pago_tarde`), `soltado` o sin lugar (`sin_apartado`): solo el paquete.
 */
export async function reservarAlPagarTx(tx: Tx, input: { saleId: string; studentId: string; paidAt: Date }, now: Date): Promise<ResultadoReserva> {
  const [venta] = await tx.select({ classId: sale.classId }).from(sale).where(eq(sale.id, input.saleId));
  if (!venta?.classId) return { reservada: false, porque: 'sin_clase', perdioLugar: false };
  const hold = await lugarDeVenta(tx, input.saleId);
  if (!hold || hold.status === 'soltado') return { reservada: false, porque: 'sin_apartado', perdioLugar: false };
  if (hold.status === 'usado') return { reservada: false, porque: 'ya_tenia', perdioLugar: false };
  // `usarLugarTx` no comprueba clase ni alumna (L1): el lugar es de esta venta, y tiene que ser de su clase y de ella. Si no,
  // es un error de programa (y quien llama bloqueó otra clase: el orden de candados no se cumpliría).
  if (hold.classId !== venta.classId || hold.studentId !== input.studentId) throw new Error('El lugar apartado no es de la clase ni de la alumna de su venta.');
  if (hold.status === 'vencido' && !pagoAntesDelCierre(input.paidAt, hold.closedAt!)) return { reservada: false, porque: 'pago_tarde', perdioLugar: false };
  const apartado = hold.status === 'apartado';

  const noSe = async (porque: PorQueNoReservo): Promise<ResultadoReserva> => {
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
  try {
    assertBookable(cls, now, rules, await diasAbiertos(tx, cls.localDate));
  } catch (e) {
    if (e instanceof UserFacingError) return noSe('clase_no_abierta');
    throw e;
  }
  try {
    await assertNotBooked(tx, input.studentId, cls.id);
  } catch (e) {
    if (e instanceof UserFacingError) return noSe('ya_tenia');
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
  const r = await insertBooking(tx, actor, { studentId: input.studentId, cls, reformer: elegido, pkg, reason: 'reserva', rules, now, avisar: true });
  if (apartado) {
    // `usarLugarTx` no revisa que la reserva sea la del lugar (L1): misma alumna, misma clase y mismo reformer. Con el lugar
    // apartado, `reformerForStudent` da su reformer o lanza; si no coincide, es un error de programa y se deshace todo.
    if (r.reformerId !== hold.reformerId || cls.id !== hold.classId || input.studentId !== hold.studentId) {
      throw new Error('La reserva al pagar no coincide con el lugar apartado (alumna, clase o reformer).');
    }
    await usarLugarTx(tx, hold.id, r.bookingId, now);
  }
  // §6.4: `insertBooking` no la saca de la fila; igual que `bookTx`, se cierran sus entradas («esperando» u «ofrecida») de la
  // lista de espera de esa clase y, si tenía un lugar ofrecido que no es el que reservó, se vuelve a ofrecer.
  const ofrecido = await closeOwnEntries(tx, input.studentId, cls.id, now);
  if (ofrecido) await (ofrecido === elegido.id ? retryOffers : offerFreePlaces)(tx, cls, rules, now);
  return { reservada: true, bookingId: r.bookingId };
}

/**
 * Pasado esto desde el cobro, la confirmación ya no la vio en pantalla (§6.7, `compra_lista`). No es `AVISO_TARDA_MS` (G2,
 * la pantalla), aunque hoy valgan lo mismo: si una cambia, la otra no.
 */
export const LISTA_TARDE_MS = 120_000;
export type AvisoCompra = 'compra_lista' | 'compra_sin_lugar' | 'compra_sin_entregar';

/** Spec 3b, §6.7: cuál de los tres avisos le toca, o ninguno. Con la cuenta desactivada, ninguno (§6.5). */
export function avisoDeCompra(
  e: { sinEntregar: number; reserva: ResultadoReserva | null; ventaCerrada: boolean; pagadoEn: Date; cuentaActiva: boolean },
  now: Date,
): AvisoCompra | null {
  if (!e.cuentaActiva) return null;
  if (e.sinEntregar > 0) return 'compra_sin_entregar';
  if (e.reserva && !e.reserva.reservada && e.reserva.perdioLugar) return 'compra_sin_lugar';
  if (e.ventaCerrada || now.getTime() - e.pagadoEn.getTime() > LISTA_TARDE_MS) return 'compra_lista';
  return null;
}

/** Los avisos de la compra salen hasta que H6 ponga sus textos (decisión 9 del plan). */
export const AVISOS_COMPRA_LISTOS = false as boolean;

/** Manda el aviso con `notifyStudent` cuando estén listos. Hoy no hace nada y devuelve false. */
export async function avisarCompraTx(tx: Tx, a: { studentId: string; saleId: string; cual: AvisoCompra }): Promise<boolean> {
  if (!AVISOS_COMPRA_LISTOS) return false;
  void tx; // H6 lo usa con `notifyStudent`
  throw new Error(`Los avisos de compra aún no tienen textos (H6): ${a.cual}.`);
}
