import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, paymentHold, reformer, waitlistEntry } from '@/db/schema';
import { freeReformers } from '@/lib/booking/core';
import { getBookingRules } from '@/lib/booking/rules';
import { isUuid } from '@/lib/validation';
import type { Equipo } from './acceso';
import { coachesSinCuenta } from './avisos-coach';
import { diaParaEquipo, type ClaseEquipo } from './dia';

/**
 * `avisara`: a cuántas les avisaría moverla ahora. `sinCuenta`: su coach no tiene cuenta activa, así que no le llega «Tu
 * clase pasó a…» («… avísale tú.», bloque 8, punto 13). `cierraMinutos`: cuánto antes cierra la reserva, para tachar en la
 * tira las horas que ya cerraron (`tiraParaMover`; el servidor tampoco deja moverla ahí). `lugaresEnPago`: lugares
 * apartados mientras pagan en línea, que se soltarán al mover (spec 3b §5.7); solo está si hay (lo pinta H8).
 */
export type ParaMover = { delDia: ClaseEquipo[]; avisara: { alumnas: number; enEspera: number }; sinCuenta: boolean; cierraMinutos: number; lugaresEnPago?: number };

/**
 * Lo que pide la hoja «Mover la clase»: las clases de su día (para saber qué horas chocan) y a cuántas se les avisaría, con
 * las mismas condiciones con que avisa `moveClassInTx`: las reservadas y la fila de espera. La oferta que ya venció no
 * cuenta, aunque el reloj aún no la barra: al mover se vence primero (`expireDueOffers`). Salvo si su reformer salió de uso y
 * no hay otro libre: vuelve a esperar (`expireOffer`) y sí se le avisa. Si la persona no ve la clase,
 * nada. `delDia` no la trae y la hoja lo dice.
 */
export async function paraMover(db: DbOrTx, e: Equipo, classId: string, now: Date): Promise<ParaMover> {
  const nada = { alumnas: 0, enEspera: 0 };
  const { cierraMinutos } = await getBookingRules(db);
  const [c] = isUuid(classId) ? await db.select({ dia: classSession.localDate, coachId: classSession.coachId }).from(classSession).where(eq(classSession.id, classId)) : [];
  if (!c) return { delDia: [], avisara: nada, sinCuenta: false, cierraMinutos };
  const delDia = await diaParaEquipo(db, e, c.dia, now);
  if (!delDia.some((x) => x.id === classId)) return { delDia, avisara: nada, sinCuenta: false, cierraMinutos };
  const sinCuenta = (await coachesSinCuenta(db, [c.coachId])).has(c.coachId);
  const cuantas = sql<number>`count(*)::int`;
  const [lugar] = await db
    .select({ n: cuantas })
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.status, 'reservada')));
  const enPie = and(eq(waitlistEntry.status, 'ofrecida'), or(isNull(waitlistEntry.offerExpiresAt), gt(waitlistEntry.offerExpiresAt, now)));
  const [fila] = await db
    .select({ n: cuantas })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), or(eq(waitlistEntry.status, 'esperando'), enPie)));
  const [sinReformer] = await db
    .select({ n: cuantas })
    .from(waitlistEntry)
    .innerJoin(reformer, eq(reformer.id, waitlistEntry.reformerId))
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.status, 'ofrecida'), lte(waitlistEntry.offerExpiresAt, now), eq(reformer.inUse, false)));
  const vuelven = sinReformer.n > 0 && (await freeReformers(db, classId)).length === 0 ? sinReformer.n : 0;
  const [pago] = await db
    .select({ n: cuantas })
    .from(paymentHold)
    .where(and(eq(paymentHold.classId, classId), eq(paymentHold.status, 'apartado')));
  return { delDia, avisara: { alumnas: lugar.n, enEspera: fila.n + vuelven }, sinCuenta, cierraMinutos, ...(pago.n > 0 ? { lugaresEnPago: pago.n } : {}) };
}
