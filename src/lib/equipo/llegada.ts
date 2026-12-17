import { and, eq, inArray } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, classSession, packageType, reformer, sale } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { bookTx } from '@/lib/booking/book';
import { CancelChangedError } from '@/lib/booking/cancel';
import { HOLDING, NoCreditError, inBookingTx, loadPackages, lockClass, lockStudent, usedThatDay } from '@/lib/booking/core';
import { ventaLeSirve } from '@/lib/booking/decide';
import { fechasEnFila } from '@/lib/booking/fila';
import { settleDueOffers } from '@/lib/booking/offers';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { candadoCaja } from '@/lib/dinero/candados';
import { UserFacingError } from '@/lib/errors';
import { isStudentId, isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, acceso, puede, type Equipo } from './acceso';
import { NO_ALUMNA, crearAlumnaEnTx, type DatosAlumna } from './alumna-datos';
import { cuando, nombreDe, paraEquipo } from './reservas';
import { unaSolaVez, venderEnTx, type PaqueteAVender, type Venta } from './ventas';

export type Recibir = {
  classId: string;
  reformerId?: string;
  alumna: { studentId: string } | { nueva: DatosAlumna };
  paquete?: PaqueteAVender;
  /** «Llegó sin reserva»: clase de hoy no cerrada, hasta que termina (decisión 3). Sin esto, la ventana de siempre. */
  llegada: boolean;
};
export type Recibida = { studentId: string; bookingId: string; reformerNumber: number; packageId: string; venta: Venta | null };

/**
 * «Llegó sin reserva» (D-38, 6) y reservarle a una alumna sin clases: quién es, con qué entra, en qué lugar y cómo paga,
 * guardado todo al final en una transacción (D-38, 7). Orden de candados: con venta, la caja (compartido); luego la clase
 * y la alumna (spec del dinero, §9; `venderEnTx` bloquea a la alumna). Si algo falla (el lugar se tomó, ya terminó), no queda ni la alumna nueva
 * ni la venta. Con `llegada`, sin avisos a la alumna (`avisar: false`, pregunta 7). `settleDueOffers` corre antes de
 * revisar que quien actúa ve la clase, igual que en el bloque 1: solo resuelve ofertas vencidas y no hace daño.
 */
/**
 * Que el paquete que se le va a vender le sirva para una clase de `fecha` (`ventaLeSirve`); si no, el mismo error que daría
 * la reserva después (`NoCreditError`, «No le quedan clases para este día.» para el equipo): así nada se vende. Un tipo que no
 * existe sigue a `venderEnTx`, que lo dice. Bloquea a la alumna (después de la clase, el orden de siempre).
 */
async function ventaQueSirva(tx: Tx, studentId: string, typeKey: string, fecha: string, now: Date): Promise<void> {
  await lockStudent(tx, studentId);
  const [t] = await tx.select({ classes: packageType.classes, validityDays: packageType.validityDays, isTrial: packageType.isTrial }).from(packageType).where(eq(packageType.key, typeKey));
  if (!t) return;
  const rules = await getBookingRules(tx);
  const hoy = studioDate(now);
  const pkgs = await loadPackages(tx, studentId);
  if (!ventaLeSirve(pkgs, t, fecha, hoy, await usedThatDay(tx, studentId, fecha, rules), rules, await fechasEnFila(tx, studentId, pkgs, hoy))) throw new NoCreditError();
}

export async function recibirAlumna(db: Db, e: Equipo, input: Recibir, now: Date): Promise<Recibida> {
  const actor = puede(e, 'reservas.alumnas');
  if ('nueva' in input.alumna) puede(e, 'alumnas.alta');
  else if (!isStudentId(input.alumna.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (input.paquete) puede(e, input.paquete.pago.cortesia ? 'paquetes.cortesia' : 'paquetes.vender');
  if (!isUuid(input.classId)) throw new UserFacingError(NO_ENCONTRADA);

  const recibir = async (): Promise<Recibida> => {
    await settleDueOffers(db, input.classId, now);
    try {
      return await inBookingTx(
        db,
        async (tx) => {
          // Con venta, la caja antes que la clase (spec del dinero, §9); sin venta no se toma: no mueve dinero.
          if (input.paquete) await candadoCaja(tx, 'compartido');
          const cls = await lockClass(tx, input.classId);
          if (!acceso(e, cls, now, await getBookingRules(tx)).ver) throw new UserFacingError(NO_ENCONTRADA);
          if (input.llegada && cls.localDate !== studioDate(now)) throw new UserFacingError('Esa clase no es de hoy.');
          const studentId = 'nueva' in input.alumna ? await crearAlumnaEnTx(tx, e, input.alumna.nueva, now) : input.alumna.studentId;
          // Antes de vender: si el paquete nuevo no le sirve para esta clase (espera en fila detrás de uno que ese día no le
          // sirve), no se vende (caso 2 de la revisión del dinero, 2026-12-12). Antes fallaba la reserva, ya con la venta.
          if (input.paquete && 'studentId' in input.alumna) await ventaQueSirva(tx, studentId, input.paquete.typeKey, cls.localDate, now);
          const venta = input.paquete ? await venderEnTx(tx, e, { studentId, ...input.paquete }, now) : null;
          const r = await bookTx(tx, actor, { studentId, classId: input.classId, reformerId: input.reformerId }, now, { llegada: input.llegada, avisar: !input.llegada });
          const como = input.llegada ? 'Recibió sin reserva a' : 'Reservó a';
          await logAudit(tx, { actorId: e.id, action: 'reserva.reservar', entity: 'reserva', entityId: r.bookingId, summary: `${como} ${await nombreDe(tx, studentId)} en la clase del ${cuando(r.cls)}` });
          return { studentId, bookingId: r.bookingId, reformerNumber: r.reformerNumber, packageId: r.packageId, venta };
        },
        { placeTaken: true },
      );
    } catch (err) {
      // `paraEquipo` también cambia «Ya tienes lugar en esta clase.» por «Ya tiene lugar en esta clase.».
      if (err instanceof UserFacingError && !(err instanceof CancelChangedError)) {
        err.message = err.message === 'No encontramos tu cuenta.' ? NO_ALUMNA : paraEquipo(err.message);
      }
      throw err;
    }
  };
  if (!input.paquete) return recibir();

  // Con venta: si la misma llegada ya se guardó (doble clic), se devuelve esa, con su lugar en esta clase (C3). Solo si
  // quien la pide todavía ve la clase (revisión de la tarea 6): si no, como cualquier otra clase que no ve.
  const yaRecibida = async (venta: Venta): Promise<Recibida> => {
    const [c] = await db.select().from(classSession).where(eq(classSession.id, input.classId));
    if (!c || !acceso(e, c, now, await getBookingRules(db)).ver) throw new UserFacingError(NO_ENCONTRADA);
    const [b] = await db
      .select({ id: booking.id, packageId: booking.packageId, n: reformer.number })
      .from(booking)
      .innerJoin(reformer, eq(reformer.id, booking.reformerId))
      // La reserva que se guardó con esa venta (misma hora del servicio), si sigue en pie.
      .innerJoin(sale, and(eq(sale.id, venta.ventaId), eq(sale.createdAt, booking.createdAt)))
      .where(and(eq(booking.classId, input.classId), eq(booking.studentId, venta.studentId), inArray(booking.status, HOLDING)));
    if (!b) throw new UserFacingError('Revisa los datos.');
    return { studentId: venta.studentId, bookingId: b.id, reformerNumber: b.n, packageId: b.packageId, venta };
  };
  // Lo que se espera de la venta repetida: su id si ya es alumna; el correo si es nueva (revisión en xhigh, 2); y que se
  // guardó con una reserva en esta clase (revisión de la tarea 6): con otra clase, `VENTA_REPETIDA`.
  const esperada = {
    classId: input.classId,
    alumna: 'studentId' in input.alumna ? { studentId: input.alumna.studentId } : { email: input.alumna.nueva.email },
    typeKey: input.paquete.typeKey,
    pago: input.paquete.pago,
  };
  return unaSolaVez(db, input.paquete.ventaId, esperada, yaRecibida, recibir);
}
