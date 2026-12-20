import { eq } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking } from '@/db/schema';
import { VERSION_DATOS } from '@/lib/avisos/datos';
import { UserFacingError } from '@/lib/errors';
import {
  PlaceTakenError,
  SIN_MARCA,
  addMovement,
  assertActsFor,
  claseDelAviso,
  classLabel,
  classOfBooking,
  freeReformers,
  inBookingTx,
  lockClass,
  lockOwnBooking,
  lockStudent,
  notifyStudent,
  packageOf,
  reformerNumber,
  type BookingActor,
  type ClassRow,
} from './core';
import { cancelKind, cancelarHorasEn, faltanMenos, movidaDespues } from './decide';
import { acomodarFila } from './fila';
import { notices } from './notices';
import { expireDueOffers, offerFreePlaces, retryOffers, settleDueOffers } from './offers';
import { getBookingRules, type BookingRules } from './rules';
import { studioDate } from './time';

const NOT_FOUND = 'No encontramos esa reserva.';
/**
 * La lista ya la marcó como que llegó (antes de la hora, la reserva sigue `reservada`): ya no se cancela, ni ella ni el
 * equipo (decisión del usuario del 2026-12-08: si no toma la clase, no la recupera). Al equipo le llega `YA_LLEGO`.
 */
export const YA_LLEGASTE = 'Ya te marcaron como que llegaste: esta clase ya no se puede cancelar.';

/**
 * Se le preguntó con «a tiempo» y, mientras leía la ventana, se hizo tarde. No se cancela: perdería la clase
 * sin que se lo dijéramos. La pantalla le vuelve a preguntar con el texto de tarde. También sale si llamó sin
 * `expected`, que para la alumna cuenta como «a tiempo».
 */
export class CancelChangedError extends UserFacingError {
  readonly code = 'ya_es_tarde' as const;
  constructor(hours: number) {
    super(`Ya ${faltanMenos(hours).toLowerCase()} para tu clase, así que si la cancelas sí se usa de tu paquete.`);
    this.name = 'CancelChangedError';
  }
}

/**
 * Cancelar una reserva (regla 4). A tiempo, la clase regresa a su paquete; tarde, se pierde.
 * En los dos casos el lugar queda libre. La pantalla pregunta antes de llamar aquí y manda en `expected` lo que
 * le preguntó: si fue «a tiempo» y ya es tarde, no cancela (`CancelChangedError`).
 * Sin `expected`, la alumna cuenta como «a tiempo»: nunca pierde una clase sin que se lo digamos. El equipo y el
 * sistema, sin `expected`, cancelan sin preguntar.
 * Si la cancela el equipo, la alumna recibe «El estudio canceló tu reserva» (casos de Fable del panel, 2). `alGuardar`
 * corre al final, en la misma transacción y con la clase bloqueada: ahí el panel escribe la bitácora (si falla, no se
 * cancela nada).
 */
export async function cancelBooking(
  db: Db,
  actor: BookingActor,
  input: { studentId: string; bookingId: string; expected?: 'a_tiempo' | 'tarde' },
  now: Date,
  alGuardar?: (tx: Tx, r: { cls: ClassRow; bookingId: string; kind: 'a_tiempo' | 'tarde' }) => Promise<void>,
): Promise<{ kind: 'a_tiempo' | 'tarde' }> {
  assertActsFor(actor, input.studentId, NOT_FOUND);
  const classId = await classOfBooking(db, input.bookingId, input.studentId);
  await settleDueOffers(db, classId, now);
  return inBookingTx(db, async (tx) => {
    const r = await cancelBookingTx(tx, actor, { ...input, classId }, now, await getBookingRules(tx));
    await alGuardar?.(tx, r);
    return { kind: r.kind };
  });
}

/**
 * El cuerpo de `cancelBooking` en una transacción ya abierta (plan de la 2b, tarea 9): bloquea la clase (`classId`, que
 * quien llama leyó antes y sin candado con `classOfBooking`), vence sus ofertas pasadas, bloquea a la alumna y su reserva,
 * cancela con la regla 4, acomoda la fila, ofrece el lugar y, si cancela el equipo, le avisa. Lo de `settleDueOffers` va
 * antes, fuera de la transacción: lo hace quien llama.
 * Con `opts.regresa`, quien llama le devuelve la clase en esta misma transacción («Cancelar tarde y regresar» del panel):
 * el aviso dice «La clase regresó a tu paquete.» y no que sí se usó (decisión 10 del plan de la 2b).
 */
export async function cancelBookingTx(
  tx: Tx,
  actor: BookingActor,
  input: { studentId: string; bookingId: string; classId: string; expected?: 'a_tiempo' | 'tarde' },
  now: Date,
  rules: BookingRules,
  opts: { regresa?: boolean } = {},
): Promise<{ cls: ClassRow; bookingId: string; kind: 'a_tiempo' | 'tarde' }> {
  assertActsFor(actor, input.studentId, NOT_FOUND);
  const expected = input.expected ?? (actor.kind === 'alumna' ? 'a_tiempo' : undefined);
  const cls = await lockClass(tx, input.classId);
  // Las ofertas que ya pasaron de su hora se vencen aquí, aunque el reloj no haya pasado.
  await expireDueOffers(tx, cls, rules, now);
  await lockStudent(tx, input.studentId);
  const b = await lockOwnBooking(tx, input.bookingId, input.studentId);
  // La regla de horas y el lugar que se ofrece son de la clase bloqueada: la reserva tiene que ser de esa clase.
  if (b.classId !== cls.id) throw new UserFacingError(NOT_FOUND);
  const kind = cancelKind(cls.startsAt, now, rules, movidaDespues(cls, b));
  if (kind === 'ya_empezo') throw new UserFacingError('Esta clase ya empezó.');
  // Antes de preguntar «ya es tarde»: marcada como que llegó, no se cancela ni a tiempo ni tarde (`alumnaDeLaClase` no lo ofrece).
  if (b.attendance === 'llego') throw new UserFacingError(YA_LLEGASTE);
  if (expected === 'a_tiempo' && kind === 'tarde') throw new CancelChangedError(cancelarHorasEn(rules, now));
  await tx
    .update(booking)
    .set({ status: kind === 'a_tiempo' ? 'cancelada' : 'cancelada_tarde', cancelledAt: now, updatedAt: now, ...SIN_MARCA })
    .where(eq(booking.id, b.id));
  const pkg = await packageOf(tx, b.packageId);
  await addMovement(tx, actor, {
    pkg,
    studentId: input.studentId,
    delta: kind === 'a_tiempo' ? 1 : 0,
    reason: kind === 'a_tiempo' ? 'cancelacion' : 'cancelacion_tarde',
    bookingId: b.id,
  });
  // Regla 1: una clase que suelta el de la fila puede regresarlo a su lugar. Si ya empezó, no se mueve.
  await acomodarFila(tx, input.studentId, studioDate(now));
  // El lugar queda libre: si hay fila, se aparta para la primera (regla 7).
  await offerFreePlaces(tx, cls, rules, now);
  if (actor.kind === 'equipo') {
    // Con `regresa`, la clase vuelve a su paquete en esta misma transacción: el texto es el de «a tiempo».
    const como = opts.regresa ? 'a_tiempo' : kind;
    const ilimitado = pkg.classes === null;
    const datos = { v: VERSION_DATOS, tipo: 'reserva_cancelada', clase: await claseDelAviso(tx, cls), version: 'equipo', tarde: como === 'tarde', ilimitado, tardeGasta: rules.ilimitadoTardeGastaDia } as const;
    await notifyStudent(tx, input.studentId, notices.reservaCancelada(b.id, await classLabel(tx, cls), como, ilimitado, rules.ilimitadoTardeGastaDia), { datos });
  }
  return { cls, bookingId: b.id, kind };
}

/** Cambiar de reformer en la misma clase (regla 5): hasta que empiece, sin tocar el saldo. */
export async function changeReformer(db: Db, actor: BookingActor, input: { studentId: string; bookingId: string; reformerId: string }, now: Date): Promise<{ reformerNumber: number }> {
  assertActsFor(actor, input.studentId, NOT_FOUND);
  const classId = await classOfBooking(db, input.bookingId, input.studentId);
  await settleDueOffers(db, classId, now);
  return inBookingTx(
    db,
    async (tx) => {
      const rules = await getBookingRules(tx);
      const cls = await lockClass(tx, classId);
      // Una oferta vencida no aparta su reformer, aunque el reloj todavía no haya pasado.
      await expireDueOffers(tx, cls, rules, now);
      await lockStudent(tx, input.studentId);
      const b = await lockOwnBooking(tx, input.bookingId, input.studentId);
      if (cls.status !== 'programada' || now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
      // El mismo que ya tiene: no hay nada que cambiar.
      if (b.reformerId === input.reformerId) return { reformerNumber: await reformerNumber(tx, b.reformerId) };
      const chosen = (await freeReformers(tx, cls.id)).find((r) => r.id === input.reformerId);
      if (!chosen) throw new PlaceTakenError();
      await tx.update(booking).set({ reformerId: chosen.id, updatedAt: now }).where(eq(booking.id, b.id));
      // Cambiarse de reformer ella ya está en Mis clases (G4): solo si lo cambia el estudio.
      if (actor.kind !== 'alumna') await notifyStudent(tx, input.studentId, notices.reservaCambiada(b.id, await classLabel(tx, cls), chosen.number, now));
      // Cambiarse de reformer no libera ningún lugar: por turnos se reintenta, como en el 2a; para todas no se vuelve a avisar.
      await retryOffers(tx, cls, rules, now);
      return { reformerNumber: chosen.number };
    },
    { placeTaken: true },
  );
}
