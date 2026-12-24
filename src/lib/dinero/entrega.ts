import { and, asc, eq } from 'drizzle-orm';
import type { Tx } from '@/db';
import { sale, saleLine, student } from '@/db/schema';
import { esCorreoDeBorrada } from '@/lib/alumna-borrada';
import type { StudioActor } from '@/lib/booking/core';
import { MUESTRA_YA_USADA, candadoCelularMuestra, muestraConMismoCelular, muestraTomadaTx } from '@/lib/booking/muestra';
import { MUESTRA_UNA_VEZ, darPaqueteTx, type CopiaPaquete } from '@/lib/booking/packages';
import { emitirReciboPagoTx } from './recibo';
import { aRevisarTx } from './revisar';

/**
 * Por qué no se entregó lo que pagó una alumna que ya se borró (`delivery_issue`). No dice nada de ella, y tampoco si ya
 * había tomado la muestra: de una borrada no se sabe.
 */
export const CUENTA_BORRADA = 'La cuenta se borró antes de que llegara el pago.';

/**
 * El candado del celular de la muestra, si la venta trae un renglón de muestra, en el orden de la spec 3b §7 (caja, clase,
 * alumna, **celular, venta**). Quien entrega por la pasarela (E2) lo toma después de bloquear a la alumna y antes de
 * `bloquearVentas`: así no se traba con la caja que, con el celular tomado, cancela la compra en línea abierta (3b-1).
 * Lee los renglones sin candado: el de muestra no cambia después de crearse. Volver a tomarlo dentro de `entregarVentaTx`
 * no hace nada: el candado de aviso ya es de esta transacción.
 */
export async function candadoMuestraDeVentaTx(tx: Tx, saleId: string, studentId: string): Promise<void> {
  const [m] = await tx
    .select({ id: saleLine.id })
    .from(saleLine)
    .where(and(eq(saleLine.saleId, saleId), eq(saleLine.isTrial, true)))
    .limit(1);
  if (m) await candadoCelularMuestra(tx, studentId);
}

/**
 * Por qué un renglón de muestra no se puede entregar, o null: ya la tomó con esta cuenta (un paquete de muestra sin
 * anular: la compró en recepción mientras pagaba, spec 3b §7), o la tomó otra cuenta con su celular (el texto que no
 * nombra a nadie). Toma el candado del celular, como `darPaqueteTx`.
 */
async function muestraNoSeEntrega(tx: Tx, studentId: string): Promise<string | null> {
  if (await muestraTomadaTx(tx, studentId)) return MUESTRA_UNA_VEZ;
  await candadoCelularMuestra(tx, studentId);
  return (await muestraConMismoCelular(tx, studentId)) ? MUESTRA_YA_USADA : null;
}

/** Si la cuenta es la de una alumna que se borró. Con ella bloqueada: borrarla toma ese mismo candado (`borrarAlumna`). */
async function esDeBorrada(tx: Tx, studentId: string): Promise<boolean> {
  const [a] = await tx.select({ email: student.email }).from(student).where(eq(student.id, studentId));
  return !!a && esCorreoDeBorrada(a.email);
}

/**
 * Entrega lo que se vendió (spec del dinero, §7, «Entrega»; B5). **Antes:** la alumna bloqueada (caja: `lockStudent`;
 * pasarela: `lockStudentRow`, sin pedir su cuenta activa: el paquete es suyo aunque la cuenta esté desactivada), por la
 * pasarela el celular (`candadoMuestraDeVentaTx`), y la venta bloqueada (o recién creada en esta misma transacción) y ya
 * `pagada`. Se llama una sola vez, en la transacción que la deja `pagada`: un renglón ya entregado o ya anotado es un
 * error del programa.
 * - Cada renglón `paquete`: el paquete de **su copia** (si el tipo cambió o ya no se vende, lo que se compró), con origen
 *   `venta` y la fila del 2 (`darPaqueteTx`), ligado al renglón (`package_id`, una sola vez).
 * - En caja, si no se puede entregar (la muestra ya tomada, por cuenta o por celular), lanza el error del 2 y quien vende
 *   deshace todo: la persona está enfrente. Por la pasarela, el renglón queda sin `package_id`, con `delivery_issue` (el
 *   mismo texto), y sale en «Por revisar» (`sin_entregar`); el cobro se queda.
 * - Lo mismo, con todos sus renglones, si la alumna ya se borró (`CUENTA_BORRADA`; decidido por el usuario, 2026-12-22): no
 *   se le entrega nada. Solo una borrada: con la cuenta nada más desactivada se entrega. En caja no pasa (`lockStudent`).
 * - Un renglón `regalo` llega con el 3e; los usos de código (3e) y el lugar apartado (3b), también después.
 * - Al final, el recibo si el total es mayor que cero (`emitirReciboPagoTx`, que toma el contador del folio: el último
 *   candado). Sale con `issued_at` = `now` y con la fecha del día del cobro, `sale.paid_at` (en línea, `cobradoEn`, que
 *   puso E2; en caja, `now`): un cobro de las 23:50 avisado a las 00:10 lleva el día del cobro (revisión del dinero, 4).
 *   La bitácora la escribe quien llama (`venderEnTx` en caja; el aviso, E2).
 */
export async function entregarVentaTx(
  tx: Tx,
  input: { saleId: string; modo: 'caja' | 'pasarela'; actor: StudioActor },
  now: Date,
): Promise<{ entregados: number; sinEntregar: number; recibo: { receiptId: string; folio: string } | null }> {
  const [venta] = await tx.select({ studentId: sale.studentId, status: sale.status }).from(sale).where(eq(sale.id, input.saleId));
  if (!venta || venta.status !== 'pagada') throw new Error(`entregarVentaTx: la venta ${input.saleId} no está pagada.`);
  const studentId = venta.studentId;
  if (!studentId) throw new Error(`entregarVentaTx: la venta ${input.saleId} no es de una alumna (el regalo sin cuenta llega con el 3e).`);
  const renglones = await tx.select().from(saleLine).where(eq(saleLine.saleId, input.saleId)).orderBy(asc(saleLine.position));
  const borrada = input.modo === 'pasarela' && (await esDeBorrada(tx, studentId));
  let entregados = 0;
  let sinEntregar = 0;
  for (const r of renglones) {
    if (r.kind !== 'paquete') throw new Error(`entregarVentaTx: el renglón ${r.position} es un regalo; llega con el 3e.`);
    if (r.packageId !== null || r.deliveryIssue !== null) throw new Error(`entregarVentaTx: el renglón ${r.position} ya se entregó (o quedó anotado sin entregar).`);
    const copia: CopiaPaquete = { typeId: r.packageTypeId, name: r.name, classes: r.classes, validityDays: r.validityDays, isTrial: r.isTrial };
    if (input.modo === 'pasarela' && (borrada || copia.isTrial)) {
      const porque = borrada ? CUENTA_BORRADA : await muestraNoSeEntrega(tx, studentId);
      if (porque) {
        await tx.update(saleLine).set({ deliveryIssue: porque }).where(eq(saleLine.id, r.id));
        await aRevisarTx(tx, { kind: 'sin_entregar', saleLineId: r.id, saleId: input.saleId });
        sinEntregar++;
        continue;
      }
    }
    const { id } = await darPaqueteTx(tx, input.actor, { studentId, copia, origin: 'venta' }, now);
    await tx.update(saleLine).set({ packageId: id }).where(eq(saleLine.id, r.id));
    entregados++;
  }
  const recibo = await emitirReciboPagoTx(tx, input.saleId, now);
  return { entregados, sinEntregar, recibo };
}
