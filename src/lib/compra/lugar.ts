import { and, asc, desc, eq, gt, inArray, ne } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { booking, paymentHold, reformer, sale, saleLine, waitlistEntry, type HoldCloseReason } from '@/db/schema';
import { PlaceTakenError, lockClass, takenReformers } from '@/lib/booking/core';
import { HOLDING, bookingWindow } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { expireDueOffers, offerFreePlaces } from '@/lib/booking/offers';
import { getBookingRules } from '@/lib/booking/rules';
import { isUuid } from '@/lib/validation';
import { venceLugar } from './lugar-puro';

/*
 * El lugar apartado mientras la alumna paga en línea (spec 3b §5). Candados: todo cambio a un lugar va con su clase
 * bloqueada; apartar, además, con la alumna, en el orden de siempre (spec 3 §9: clases por id, alumna, ventas). Cerrar,
 * pasar y usar toman ellas mismas el candado de la clase del lugar (si quien llama ya lo tiene, es el mismo). Los dos
 * únicos parciales de `payment_hold` son la red debajo. Cuenta como ocupado por su estado (`takenReformers`), no por su hora.
 */

const MIN = 60_000;

export type LugarApartado = typeof paymentHold.$inferSelect;
/**
 * Su lugar apartado, para enseñárselo a ella (lectores del horario, la clase y la lista de espera). `hasta`, en ISO. El
 * paquete de su compra y lo que vio de él (`typeId`, `priceCents`, `classes`, `validityDays`), de la copia del renglón de
 * la venta: «Seguir con el lugar 4» vuelve a pedir `empezarCompraAccion` con ese mismo paquete (T11, N5). `priceCents` es
 * el precio de lista que se copió del paquete al comprar (`sale_line.list_price_cents`), el que `empezarCompra` compara.
 */
export type MiLugarEnPago = {
  saleId: string;
  reformerId: string;
  reformer: number;
  hasta: string;
  typeId: string;
  priceCents: number;
  classes: number | null;
  validityDays: number;
};

/** El lugar, con su clase bloqueada antes y luego él mismo (la clase primero, spec 3 §9). null si no existe. */
async function lugarBloqueado(tx: Tx, holdId: string): Promise<LugarApartado | null> {
  if (!isUuid(holdId)) return null;
  const [visto] = await tx.select({ classId: paymentHold.classId }).from(paymentHold).where(eq(paymentHold.id, holdId));
  if (!visto) return null;
  await lockClass(tx, visto.classId);
  const [h] = await tx.select().from(paymentHold).where(eq(paymentHold.id, holdId)).for('no key update');
  return h ?? null;
}

/**
 * ¿Ese reformer está en uso y libre en esa clase? Los apartados cuentan por su estado. Quien llama ya venció las ofertas
 * pasadas (`expireDueOffers`, como `bookTx`): por eso se cuenta **sin** `now`. Contar con `{ now }` sin vencerlas dejaría a
 * quien compra tomar el reformer de una oferta vencida que el reloj aún no barre, saltándose a la siguiente de la fila
 * (revisión del plan, hallazgo 7).
 */
async function reformerLibre(tx: Tx, classId: string, reformerId: string): Promise<boolean> {
  if (!isUuid(reformerId)) return false;
  const [r] = await tx.select({ inUse: reformer.inUse }).from(reformer).where(eq(reformer.id, reformerId));
  if (!r?.inUse) return false;
  return !(await takenReformers(tx, [classId])).get(classId)!.has(reformerId);
}

/** ¿Ya tiene lugar en esa clase: una reserva en pie o una oferta viva? Entonces no se le aparta otro (spec 3b §5.2). */
async function yaTieneLugar(tx: Tx, studentId: string, classId: string, now: Date): Promise<boolean> {
  const [reserva] = await tx
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), inArray(booking.status, HOLDING)))
    .limit(1);
  if (reserva) return true;
  const [oferta] = await tx
    .select({ id: waitlistEntry.id })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now)))
    .limit(1);
  return !!oferta;
}

/** El reformer que soltó un lugar, a la fila, como cualquier lugar que se libera (las ofertas vencidas primero). */
async function ofrecerLoQueDeja(tx: Tx, classId: string, now: Date): Promise<void> {
  const rules = await getBookingRules(tx);
  const cls = await lockClass(tx, classId);
  await expireDueOffers(tx, cls, rules, now);
  await offerFreePlaces(tx, cls, rules, now);
}

/**
 * Desde cuándo corren sus minutos en esa clase (spec 3b §5.3; decisión 10 de la sesión 1): el primero de sus lugares en
 * esa clase creados después de su último `usado` ahí (sin `usado`, de todos). Lo que soltó antes de pagar no cuenta tras
 * pagar; los que cerró el estudio sí cuentan (no acabaron `usado`). null si no hay ninguno: corren desde ahora.
 */
async function primerLugarDesde(tx: Tx, studentId: string, classId: string): Promise<Date | null> {
  const deEllaAhi = and(eq(paymentHold.classId, classId), eq(paymentHold.studentId, studentId));
  const [ultimoUsado] = await tx
    .select({ createdAt: paymentHold.createdAt })
    .from(paymentHold)
    .where(and(deEllaAhi, eq(paymentHold.status, 'usado')))
    .orderBy(desc(paymentHold.createdAt))
    .limit(1);
  const [primero] = await tx
    .select({ createdAt: paymentHold.createdAt })
    .from(paymentHold)
    .where(and(deEllaAhi, ne(paymentHold.status, 'usado'), ultimoUsado ? gt(paymentHold.createdAt, ultimoUsado.createdAt) : undefined))
    .orderBy(asc(paymentHold.createdAt))
    .limit(1);
  return primero?.createdAt ?? null;
}

/**
 * Aparta un lugar para la venta, con la clase y la alumna ya bloqueadas (spec 3 §9). null si no se puede: la clase no está
 * programada, ya no empieza a la hora que ella vio (`vistaA`: la movieron; spec 3b §5.7, «nunca queda reservada a una
 * hora que no aceptó») o su reserva no está abierta, ella ya tiene reserva u oferta viva en esa clase, el reformer no está
 * en uso o no está libre (con las ofertas vencidas ya vencidas, como `bookTx`), o su tiempo ya pasó (`venceLugar` con su
 * primer lugar en esa clase desde su último `usado` ahí: casos 17 y 18, `primerLugarDesde`). Si ella ya tiene un lugar apartado es un error de programa:
 * se pasa con `pasarLugarTx` o se cierra antes (uno a la vez, spec 3b §5.4).
 */
export async function apartarLugarTx(
  tx: Tx,
  input: { saleId: string; studentId: string; classId: string; reformerId: string; minutosApartado: number; vistaA: Date },
  now: Date,
): Promise<LugarApartado | null> {
  const [suyo] = await tx
    .select({ id: paymentHold.id })
    .from(paymentHold)
    .where(and(eq(paymentHold.studentId, input.studentId), eq(paymentHold.status, 'apartado')))
    .limit(1);
  if (suyo) throw new Error('La alumna ya tiene un lugar apartado: se pasa con pasarLugarTx o se cierra antes de apartar otro.');
  const rules = await getBookingRules(tx);
  const cls = await lockClass(tx, input.classId);
  if (cls.status !== 'programada') return null;
  if (cls.startsAt.getTime() !== input.vistaA.getTime()) return null; // K2 ya lo revisó y respondió `algo_cambio`; esto es la red
  if (bookingWindow(cls.startsAt, now, rules, await diasAbiertos(tx, cls.localDate), cls.abiertaSolaAt !== null) !== 'abierta') return null;
  // Las ofertas que ya pasaron de su hora se vencen antes de contar: el lugar que sueltan va primero a la fila.
  await expireDueOffers(tx, cls, rules, now);
  if (await yaTieneLugar(tx, input.studentId, cls.id, now)) return null;
  if (!(await reformerLibre(tx, cls.id, input.reformerId))) return null;
  const expiresAt = venceLugar({
    primerCreadoEn: (await primerLugarDesde(tx, input.studentId, cls.id)) ?? now,
    minutosApartado: input.minutosApartado,
    cierreReserva: new Date(cls.startsAt.getTime() - rules.cierraMinutos * MIN),
  });
  if (expiresAt.getTime() <= now.getTime()) return null;
  const [h] = await tx
    .insert(paymentHold)
    // La hora que vio y aceptó (es la de la clase: revisada arriba): al pagar, si la clase ya empieza a otra, no se reserva
    // (`reservarAlPagarTx`; Fable 2 de F1).
    .values({ saleId: input.saleId, studentId: input.studentId, classId: cls.id, reformerId: input.reformerId, expiresAt, classStartsAt: cls.startsAt, status: 'apartado', createdAt: now })
    .returning();
  return h;
}

/**
 * Cierra un lugar `apartado`: `vencido` (solo por `tiempo`) o `soltado` (por cualquier otra razón). Si ya no está
 * apartado, no hace nada y da false (el «una vez» del caso 23). Con `ofrecer`, su reformer va a la fila en la misma
 * transacción (`offerFreePlaces`: por turnos se aparta a la primera que pueda; cerca de la clase, se avisa a todas).
 */
export async function cerrarLugarTx(tx: Tx, holdId: string, cierre: { status: 'vencido' | 'soltado'; reason: HoldCloseReason; ofrecer: boolean }, now: Date): Promise<boolean> {
  if ((cierre.status === 'vencido') !== (cierre.reason === 'tiempo')) throw new Error('Un lugar vence solo por tiempo, y por tiempo solo vence.');
  const h = await lugarBloqueado(tx, holdId);
  if (!h || h.status !== 'apartado') return false;
  await tx.update(paymentHold).set({ status: cierre.status, closeReason: cierre.reason, closedAt: now }).where(eq(paymentHold.id, h.id));
  if (cierre.ofrecer) await ofrecerLoQueDeja(tx, h.classId, now);
  return true;
}

/**
 * El lugar pasa a la compra nueva en la misma clase (spec 3b §5.4): cierra el viejo (`soltado`, `otra_compra`, sin
 * ofrecerlo: nunca queda libre en medio) y aparta el nuevo con la misma hora de vencimiento. Si cambió de reformer, el
 * nuevo tiene que estar libre (si no, `PlaceTakenError`, que K2 traduce a `lugar_tomado`) y el que deja se ofrece. Que la
 * venta nueva no sea de la misma alumna es un error de programa. El reformer de antes y por qué cambió (T13): si ella eligió
 * otro reformer, el nuevo va sin ellos (ya no hay nada que avisarle); con el mismo (otro paquete), los copia: el lugar sigue
 * siendo el que le cambió el estudio y Pago se lo sigue diciendo.
 */
export async function pasarLugarTx(tx: Tx, input: { holdId: string; saleId: string; reformerId: string }, now: Date): Promise<LugarApartado> {
  const viejo = await lugarBloqueado(tx, input.holdId);
  if (!viejo || viejo.status !== 'apartado') throw new Error('El lugar que se pasa a otra compra ya no está apartado.');
  const [venta] = isUuid(input.saleId) ? await tx.select({ studentId: sale.studentId }).from(sale).where(eq(sale.id, input.saleId)) : [];
  if (venta?.studentId !== viejo.studentId) throw new Error('La compra a la que se pasa el lugar es de otra alumna (o no existe).');
  const cambia = input.reformerId !== viejo.reformerId;
  if (cambia) {
    // Como al apartar: las ofertas vencidas se vencen antes de contar (el mismo candado de la clase que ya tomó `lugarBloqueado`).
    await expireDueOffers(tx, await lockClass(tx, viejo.classId), await getBookingRules(tx), now);
    if (!(await reformerLibre(tx, viejo.classId, input.reformerId))) throw new PlaceTakenError();
  }
  await tx.update(paymentHold).set({ status: 'soltado', closeReason: 'otra_compra', closedAt: now }).where(eq(paymentHold.id, viejo.id));
  const [nuevo] = await tx
    .insert(paymentHold)
    .values({
      saleId: input.saleId,
      studentId: viejo.studentId,
      classId: viejo.classId,
      reformerId: input.reformerId,
      expiresAt: viejo.expiresAt,
      classStartsAt: viejo.classStartsAt,
      status: 'apartado',
      createdAt: now,
      reformerAntesId: cambia ? null : viejo.reformerAntesId,
      reformerCambio: cambia ? null : viejo.reformerCambio,
    })
    .returning();
  if (cambia) await ofrecerLoQueDeja(tx, viejo.classId, now);
  return nuevo;
}

/**
 * El lugar se vuelve reserva: `usado` con su `booking_id`. Si ya no está apartado, o la reserva no es de ella, de esa clase
 * y de ese reformer, es un error de programa (N1 lo revisa antes).
 */
export async function usarLugarTx(tx: Tx, holdId: string, bookingId: string, now: Date): Promise<void> {
  const h = await lugarBloqueado(tx, holdId);
  if (!h || h.status !== 'apartado') throw new Error('El lugar ya no está apartado: no se puede volver reserva.');
  const [b] = isUuid(bookingId)
    ? await tx.select({ studentId: booking.studentId, classId: booking.classId, reformerId: booking.reformerId }).from(booking).where(eq(booking.id, bookingId))
    : [];
  if (!b || b.studentId !== h.studentId || b.classId !== h.classId || b.reformerId !== h.reformerId) throw new Error('La reserva no es de ese lugar: otra alumna, clase o reformer.');
  await tx.update(paymentHold).set({ status: 'usado', bookingId, closedAt: now }).where(eq(paymentHold.id, h.id));
}

/**
 * Ella reservó esa clase por otro camino (su paquete, un cambio de reserva, el equipo por ella): su lugar apartado ahí se
 * suelta con `reservo_aparte` (spec 3b §5.8) y su compra sigue, sin lugar. Si reservó otro reformer, el que apartaba va a
 * la fila; si reservó el mismo, no se liberó nada. Con la clase y la alumna ya bloqueadas por quien llama (`bookTx`,
 * `moveBooking`). No va en `insertBooking`: N1 reserva al pagar con `insertBooking` y `usarLugarTx`. false si no tenía.
 */
export async function soltarPorReservaTx(tx: Tx, studentId: string, classId: string, reformerId: string, now: Date): Promise<boolean> {
  const [h] = await tx
    .select({ id: paymentHold.id, reformerId: paymentHold.reformerId })
    .from(paymentHold)
    .where(and(eq(paymentHold.studentId, studentId), eq(paymentHold.classId, classId), eq(paymentHold.status, 'apartado')))
    .limit(1);
  if (!h) return false;
  return cerrarLugarTx(tx, h.id, { status: 'soltado', reason: 'reservo_aparte', ofrecer: h.reformerId !== reformerId }, now);
}

/** Sin candado: el `apartado` de la alumna (uno a la vez). */
export async function lugarApartadoDe(db: DbOrTx, studentId: string): Promise<LugarApartado | null> {
  const [h] = await db.select().from(paymentHold).where(and(eq(paymentHold.studentId, studentId), eq(paymentHold.status, 'apartado'))).limit(1);
  return h ?? null;
}

/** Sin candado: los `apartado` de una clase, por la hora en que se apartaron (el salón, los lugares libres y la fila). */
export async function apartadosDeClase(db: DbOrTx, classId: string): Promise<LugarApartado[]> {
  if (!isUuid(classId)) return [];
  return db.select().from(paymentHold).where(and(eq(paymentHold.classId, classId), eq(paymentHold.status, 'apartado'))).orderBy(asc(paymentHold.createdAt), asc(paymentHold.id));
}

/** El último lugar de una venta, en el estado que esté. */
export async function lugarDeVenta(db: DbOrTx, saleId: string): Promise<LugarApartado | null> {
  if (!isUuid(saleId)) return null;
  const [h] = await db.select().from(paymentHold).where(eq(paymentHold.saleId, saleId)).orderBy(desc(paymentHold.createdAt), desc(paymentHold.id)).limit(1);
  return h ?? null;
}

/** Su lugar apartado con el número del reformer, para los lectores de la alumna (L2). null si no tiene. */
export async function miLugarEnPago(db: DbOrTx, studentId: string): Promise<{ classId: string; lugar: MiLugarEnPago } | null> {
  const [r] = await db
    .select({
      classId: paymentHold.classId,
      saleId: paymentHold.saleId,
      reformerId: paymentHold.reformerId,
      numero: reformer.number,
      expiresAt: paymentHold.expiresAt,
      typeId: saleLine.packageTypeId,
      priceCents: saleLine.listPriceCents,
      classes: saleLine.classes,
      validityDays: saleLine.validityDays,
    })
    .from(paymentHold)
    .innerJoin(reformer, eq(reformer.id, paymentHold.reformerId))
    // El renglón de la compra (uno solo, posición 1, como lo crea `empezarCompra` y lo lee `compraParaAlumna`).
    .innerJoin(saleLine, and(eq(saleLine.saleId, paymentHold.saleId), eq(saleLine.position, 1)))
    .where(and(eq(paymentHold.studentId, studentId), eq(paymentHold.status, 'apartado')))
    .limit(1);
  if (!r) return null;
  const { classId, numero, expiresAt, ...resto } = r;
  return { classId, lugar: { ...resto, reformer: numero, hasta: expiresAt.toISOString() } };
}
