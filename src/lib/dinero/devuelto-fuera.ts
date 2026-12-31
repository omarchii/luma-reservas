import { and, asc, count, eq, inArray, isNull, or } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { gatewayEvent, moneyReview, payment, refund, sale, type EventType, type Provider } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { inBookingTx, lockStudentRow } from '@/lib/booking/core';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { formatMXN } from '@/lib/formato-dinero';
import { quienDe } from '@/lib/pagos/aplicar';
import { conTope, conductorDe } from '@/lib/pagos/conductores';
import type { Conductor, DevolucionHecha, EstadoCobro } from '@/lib/pagos/tipos';
import { isUuid } from '@/lib/validation';
import { bloquearPagos, bloquearReembolsos, bloquearVentas, type PaymentRow, type RefundRow } from './candados';
import { dineroDeVenta } from './disponible';
import { emitirReciboDevolucionTx } from './recibo';
import { NO_ESTA, esDevueltoAnotable, marcarRevisadaTx, yaLaRevisoOtra, type FilaRevisar } from './revisar';

/*
 * Un pago de más que ya se devolvió desde el panel de la pasarela (spec 3 §7: «se anota como un reembolso `pasarela` ya
 * `hecho`, sin llamar a la pasarela» para devolver). Solo ese pedazo (2026-12-22): pagos de más de una venta que se cerró sin
 * entregar, sin paquete, sin clases y sin recibo de pago. Lo demás (contracargos, ventas pagadas o anuladas) es del 3d.
 * Aquí no se mueve dinero: se pregunta cuánto devolvió la pasarela y se anota lo que falte de eso. Nada se anota sin que lo
 * confirme en esta misma petición.
 */

/** La nota con que se cierran las cosas de «Por revisar» (la base la pide). Se ve en «Ya revisado» (aprobada el 2026-12-22, DIBUJO-v §3). */
export const NOTA_DEVUELTO_FUERA = 'Se devolvió desde Conekta.';
/** La nota del reembolso (`refund.note`, obligatoria): hoy no se enseña. */
const NOTA_REEMBOLSO = 'Se devolvió desde la pasarela, por fuera del sistema.';

/**
 * Por qué no se anotó, para el registro y la pantalla. `monto`: lo devuelto no cabe en lo cobrado o es menos de lo ya anotado.
 * `sin_empate`: sus devoluciones, una por una, no casan con lo ya anotado o no suman lo que falta. `estado_desconocido`: una de
 * sus devoluciones trae un estado que no se sabe qué quiere decir (ni hecha ni en camino). `varios_cargos`: la pasarela cobró más de
 * un cargo en ese cobro, y no se sabe si lo devuelto es de todos.
 */
export type MotivoNoCuadra = 'cobro' | 'no_lo_dice' | 'estado_desconocido' | 'monto' | 'sin_empate' | 'contracargo' | 'revertido' | 'varios_cargos';

export type DevueltoFuera =
  /**
   * Lo devuelto quedó anotado. `anotadoCents`: lo que se anotó ahora (0 si ya lo estaba); `devueltoCents`: todo lo anotado de
   * ese pago; `faltaCents`: lo que falta por devolver (0: sus cosas de «Por revisar» quedaron cerradas); `folios`: los «D-» de ahora,
   * uno por cada devolución de la pasarela (vacío si no se anotó nada nuevo).
   */
  | { tipo: 'anotado'; anotadoCents: number; devueltoCents: number; faltaCents: number; folios: string[] }
  /** La pasarela dice que no ha devuelto nada. */
  | { tipo: 'sin_devolver' }
  /** Hay una devolución de ese pago en camino: la pasarela lo dice, o es una nuestra que aún no confirma. */
  | { tipo: 'pendiente' }
  /** No contestó, tardó o falló: se puede volver a intentar. */
  | { tipo: 'sin_respuesta' }
  | { tipo: 'no_cuadra'; motivo: MotivoNoCuadra };

type Vista = { cosa: FilaRevisar; pago: PaymentRow; reembolsos: RefundRow[]; anotadoCents: number; faltaCents: number; contracargo: boolean };

/** La cosa con su pago y lo ya anotado de él. Lanza si no existe o no es de las que se anotan así (revisada o no). */
async function leerCosa(db: DbOrTx, id: string): Promise<Vista> {
  const [cosa] = await db.select().from(moneyReview).where(eq(moneyReview.id, id));
  if (!cosa) throw new UserFacingError(NO_ESTA);
  const [aviso] = cosa.gatewayEventId
    ? await db.select({ tipo: gatewayEvent.type, paymentId: gatewayEvent.paymentId }).from(gatewayEvent).where(eq(gatewayEvent.id, cosa.gatewayEventId))
    : [];
  const pagoId = cosa.paymentId ?? aviso?.paymentId;
  const [pago] = pagoId ? await db.select().from(payment).where(eq(payment.id, pagoId)) : [];
  const [venta] = pago ? await db.select({ status: sale.status }).from(sale).where(eq(sale.id, pago.saleId)) : [];
  if (!pago || !esDevueltoAnotable({ cosa: { kind: cosa.kind, reviewedAt: null }, avisoTipo: aviso?.tipo ?? null, pago, ventaStatus: venta?.status ?? null })) {
    throw new UserFacingError(NO_ESTA);
  }
  const reembolsos = await db.select().from(refund).where(eq(refund.paymentId, pago.id));
  const [contracargo] = await db
    .select({ id: gatewayEvent.id })
    .from(gatewayEvent)
    .where(and(eq(gatewayEvent.paymentId, pago.id), eq(gatewayEvent.type, 'contracargo')))
    .limit(1);
  const anotadoCents = reembolsos.filter((r) => r.status !== 'fallido').reduce((s, r) => s + r.amountCents, 0);
  const { disponibleCents } = await dineroDeVenta(db, pago.saleId);
  return { cosa, pago, reembolsos, anotadoCents, faltaCents: Math.max(0, Math.min(pago.amountCents - anotadoCents, disponibleCents)), contracargo: !!contracargo };
}

/** Lo que frena sin preguntarle a la pasarela. */
function freno(v: Vista): DevueltoFuera | null {
  if (v.contracargo) return { tipo: 'no_cuadra', motivo: 'contracargo' };
  // Una nuestra en camino: no se sabe si lo que diga la pasarela ya la cuenta.
  if (v.reembolsos.some((r) => r.status === 'pendiente')) return { tipo: 'pendiente' };
  // Se hizo y se revirtió: no se sabe si la pasarela la sigue contando como devuelta, y ese dinero volvió al estudio.
  if (v.reembolsos.some((r) => r.status === 'fallido' && r.doneAt !== null)) return { tipo: 'no_cuadra', motivo: 'revertido' };
  return null;
}

type Devuelto = { cents: number; partes: DevolucionHecha[] };

/** Lo que devolvió la pasarela según ella, si su respuesta es de este cobro y no deja duda; si no, por qué no. */
function devueltoSegun(e: EstadoCobro, pago: PaymentRow): Devuelto | DevueltoFuera {
  // Sin referencia nuestra no hay con qué comparar: no se da por bueno.
  const esEste = e.estado === 'pagado' && pago.providerRef !== null && e.referencia === pago.providerRef && e.montoCents === pago.amountCents && e.moneda?.toUpperCase() === 'MXN';
  if (!esEste) return { tipo: 'no_cuadra', motivo: 'cobro' };
  // Con dos cargos cobrados, lo devuelto puede ser de uno solo: no se da por devuelto todo.
  if (new Set(e.cargosCobrados).size > 1 || (e.cargosCobrados ?? []).filter((id) => id === null).length > 1) return { tipo: 'no_cuadra', motivo: 'varios_cargos' };
  if (!e.devolucion) return { tipo: 'no_cuadra', motivo: 'no_lo_dice' };
  const { devueltoCents, pendiente, desconocida, partes } = e.devolucion;
  // Gana a una pendiente: «sigue en proceso» sería decir de más.
  if (desconocida) return { tipo: 'no_cuadra', motivo: 'estado_desconocido' };
  if (pendiente) return { tipo: 'pendiente' };
  if (!Number.isSafeInteger(devueltoCents) || devueltoCents < 0 || devueltoCents > pago.amountCents) return { tipo: 'no_cuadra', motivo: 'monto' };
  return { cents: devueltoCents, partes };
}

/**
 * Las devoluciones de la pasarela que faltan por anotar, de la más vieja a la más nueva. Todo tiene que casar: cada una con su
 * id, sin repetirse; cada una de las nuestras hechas está allá con el mismo id y el mismo monto; y las demás suman justo
 * `nuevo`. Si no, null: no se sabe cuál es cuál y no se anota ninguna.
 */
function porAnotar(partes: DevolucionHecha[], nuestras: RefundRow[], nuevo: number): DevolucionHecha[] | null {
  const alla = new Map(partes.map((p) => [p.id, p]));
  if (alla.size !== partes.length) return null;
  for (const r of nuestras) {
    if (r.status !== 'hecho') continue;
    if (!r.providerRef || alla.get(r.providerRef)?.montoCents !== r.amountCents) return null;
    alla.delete(r.providerRef);
  }
  const faltan = [...alla.values()];
  if (faltan.some((p) => !p.id || !Number.isSafeInteger(p.montoCents) || p.montoCents <= 0) || faltan.reduce((s, p) => s + p.montoCents, 0) !== nuevo) return null;
  return faltan.sort((a, b) => (a.creadaEn?.getTime() ?? 0) - (b.creadaEn?.getTime() ?? 0) || a.id.localeCompare(b.id));
}

const yaAnotado = (v: Vista): DevueltoFuera => ({ tipo: 'anotado', anotadoCents: 0, devueltoCents: v.anotadoCents, faltaCents: v.faltaCents, folios: [] });

/**
 * Si la cosa ya está revisada: la misma persona con todo el dinero anotado y hecho ve lo mismo otra vez (doble toque);
 * cualquier otro caso es `ConflictError` («Ximena ya lo revisó.»), también si ella misma la cerró a mano sin anotar el dinero o
 * con una devolución nuestra todavía en camino.
 */
async function siYaRevisada(db: DbOrTx, v: Vista, actorId: string): Promise<DevueltoFuera | null> {
  if (!v.cosa.reviewedAt) return null;
  if (v.cosa.reviewedBy === actorId && v.faltaCents === 0 && !v.reembolsos.some((r) => r.status === 'pendiente')) return yaAnotado(v);
  throw await yaLaRevisoOtra(db, v.cosa);
}

/** Las vueltas si, mientras la pasarela contestaba, su respuesta quedó vieja: otra persona anotó algo de ese pago, o entró un aviso. */
const VUELTAS = 3;

/**
 * Los avisos que pueden dejar vieja lo que la pasarela dijo de sus devoluciones: los de devoluciones y contracargos, y los que
 * no se entienden (el conductor de Conekta no traduce ninguna reversión: llegaría como `otro`). Los de una compra normal de
 * Conekta también caen en `otro`: solo hacen preguntar otra vez.
 */
const LA_DEJAN_VIEJA: EventType[] = ['reembolso.hecho', 'reembolso.fallido', 'reembolso.externo', 'reembolso.revertido', 'contracargo', 'otro'];
/**
 * Cuántos de esos avisos hay guardados de una pasarela. Un aviso no se borra ni cambia de tipo: si hay más que antes de
 * preguntar, entró uno mientras contestaba. Se cuenta y no se comparan horas (`received_at` es del reloj de otra máquina), y se
 * cuentan los de cualquier pago: una reversión de algo sin anotar se queda sin pago ni reembolso, y uno ajeno solo hace
 * preguntar otra vez.
 */
async function avisosQueLaDejanVieja(db: DbOrTx, proveedor: Provider): Promise<number> {
  const [r] = await db.select({ n: count() }).from(gatewayEvent).where(and(eq(gatewayEvent.provider, proveedor), inArray(gatewayEvent.type, LA_DEJAN_VIEJA)));
  return r.n;
}

/**
 * Anota lo que la pasarela ya devolvió de un pago de más. Pide `caja.reembolsar`. `id`: la cosa de «Por revisar» (el pago de
 * más, o el aviso de su devolución). Pregunta fuera de la transacción y con tope; luego bloquea en el orden de la §9 (avisos,
 * alumna, venta, pago, reembolsos), vuelve a leer y anota solo la diferencia con lo ya anotado: nunca dos veces el mismo
 * dinero, y un reembolso por cada devolución de la pasarela, con su id (`provider_ref`) para que un `reembolso.revertido` la
 * encuentre. Si mientras contestaba entró un aviso que pueda dejar vieja su respuesta, vuelve a preguntar. Con todo devuelto,
 * cierra las cosas abiertas de ese pago: el pago de más y los avisos de sus devoluciones, también los que quedaron en `error`.
 */
export async function anotarDevueltoFuera(db: Db, e: Equipo, input: { id: string }, now: Date, conductor?: Conductor): Promise<DevueltoFuera> {
  const actor = puede(e, 'caja.reembolsar');
  if (!isUuid(input.id)) throw new UserFacingError(NO_ESTA);
  for (let vuelta = 1; vuelta <= VUELTAS; vuelta++) {
    const vista = await leerCosa(db, input.id);
    const listo = (await siYaRevisada(db, vista, actor.id)) ?? freno(vista);
    if (listo) return listo;
    const { pago } = vista;
    // Antes de preguntar: se cuenta con que la respuesta ya trae lo que había llegado (falta verlo con Conekta, Q4a §E).
    const avisosVistos = await avisosQueLaDejanVieja(db, pago.provider!);

    let estado: EstadoCobro;
    try {
      const c = conductor ?? conductorDe(db, pago.provider!);
      if (!c || c.proveedor !== pago.provider) throw new Error(`No hay conductor para ${pago.provider}.`);
      estado = await conTope(c.consultarCobro({ referencia: pago.providerRef ?? undefined, pagoId: pago.id }));
    } catch (error) {
      console.error('[pagos] la pasarela no dijo cuánto devolvió', error);
      return { tipo: 'sin_respuesta' };
    }
    const devuelto = devueltoSegun(estado, pago);
    if ('tipo' in devuelto) return devuelto;

    const r = await inBookingTx(db, (tx) => anotarTx(tx, { id: input.id, actorId: actor.id, pagoId: pago.id, saleId: pago.saleId, devuelto, anotadoVisto: vista.anotadoCents, avisosVistos }, now));
    if (r) return r;
  }
  return { tipo: 'sin_respuesta' };
}

/** null: mientras se preguntaba cambió lo anotado de ese pago, o entró un aviso que pudo dejar vieja la respuesta; hay que preguntar otra vez. */
async function anotarTx(
  tx: Tx,
  o: { id: string; actorId: string; pagoId: string; saleId: string; devuelto: Devuelto; anotadoVisto: number; avisosVistos: number },
  now: Date,
): Promise<DevueltoFuera | null> {
  // 1. Los candados, en el orden de la §9; las cosas, después de su dinero (quien las cierra a mano toma el aviso y la cosa).
  const avisos = await tx
    .select({ id: gatewayEvent.id })
    .from(gatewayEvent)
    .where(and(eq(gatewayEvent.paymentId, o.pagoId), eq(gatewayEvent.type, 'reembolso.externo')))
    .orderBy(asc(gatewayEvent.id))
    .for('no key update');
  const [deVenta] = await tx.select({ studentId: sale.studentId, buyerName: sale.buyerName }).from(sale).where(eq(sale.id, o.saleId));
  if (deVenta.studentId) await lockStudentRow(tx, deVenta.studentId); // sin exigir cuenta activa, como el aviso
  await bloquearVentas(tx, [o.saleId]);
  await bloquearPagos(tx, [o.pagoId]);
  await bloquearReembolsos(tx, (await tx.select({ id: refund.id }).from(refund).where(eq(refund.paymentId, o.pagoId))).map((r) => r.id));
  const delPago = and(eq(moneyReview.kind, 'pago_de_mas'), eq(moneyReview.paymentId, o.pagoId));
  const abiertas = await tx
    .select()
    .from(moneyReview)
    .where(
      and(
        isNull(moneyReview.reviewedAt),
        avisos.length ? or(delPago, and(inArray(moneyReview.kind, ['aviso_no_cuadra', 'aviso_error']), inArray(moneyReview.gatewayEventId, avisos.map((a) => a.id)))) : delPago,
      ),
    )
    .orderBy(asc(moneyReview.id))
    .for('no key update');

  // 2. Volver a leer ya con los candados.
  const v = await leerCosa(tx, o.id);
  const listo = (await siYaRevisada(tx, v, o.actorId)) ?? freno(v);
  if (listo) return listo;
  if (v.anotadoCents !== o.anotadoVisto || (await avisosQueLaDejanVieja(tx, v.pago.provider!)) !== o.avisosVistos) return null;

  // 3. Solo la diferencia con lo ya anotado, y solo si cabe entera y se sabe qué devoluciones son.
  const nuevo = o.devuelto.cents - v.anotadoCents;
  if (nuevo < 0 || nuevo > v.faltaCents) return { tipo: 'no_cuadra', motivo: 'monto' };
  if (o.devuelto.cents === 0) return { tipo: 'sin_devolver' };
  const partes = porAnotar(o.devuelto.partes, v.reembolsos, nuevo);
  if (!partes || (await yaUsadas(tx, v.pago, partes))) return { tipo: 'no_cuadra', motivo: 'sin_empate' };
  const quien = await quienDe(tx, deVenta);
  const folios: string[] = [];
  for (const p of partes) {
    // La hora en que la pasarela creó la devolución: de ella sale el día del «D-». Sin ella, adelantada o anterior al cobro
    // (no se pudo devolver antes de pagar), la de ahora.
    const { paidAt } = v.pago;
    const doneAt = p.creadaEn && paidAt && p.creadaEn >= paidAt && p.creadaEn <= now ? p.creadaEn : now;
    const [r] = await tx
      .insert(refund)
      .values({
        saleId: v.pago.saleId, saleLineId: null, paymentId: v.pago.id, method: 'pasarela', amountCents: p.montoCents, status: 'hecho', provider: v.pago.provider,
        providerRef: p.id, failureCode: null, classesEffect: 'dejar', classesRemoved: 0, retryOf: null, note: NOTA_REEMBOLSO, createdBy: o.actorId, createdAt: now, doneAt,
      })
      .returning({ id: refund.id });
    const { folio } = await emitirReciboDevolucionTx(tx, r.id, now);
    folios.push(folio);
    await logAudit(tx, {
      actorId: o.actorId,
      action: 'venta.devuelto_fuera',
      entity: 'venta',
      entityId: v.pago.saleId,
      summary: `Anotó una devolución de ${formatMXN(p.montoCents)} a ${quien}, hecha desde Conekta (${folio})`,
    });
  }
  const faltaCents = v.faltaCents - nuevo;
  if (faltaCents === 0) {
    for (const f of abiertas) await marcarRevisadaTx(tx, f, { actorId: o.actorId, nota: NOTA_DEVUELTO_FUERA }, now);
  }
  return { tipo: 'anotado', anotadoCents: nuevo, devueltoCents: o.devuelto.cents, faltaCents, folios };
}

/** Alguno de esos ids ya es de otro reembolso (de otro pago, o uno que falló): `refund_provider_ref_idx` no deja repetirlo. */
async function yaUsadas(tx: Tx, pago: PaymentRow, partes: DevolucionHecha[]): Promise<boolean> {
  if (partes.length === 0) return false;
  const [r] = await tx
    .select({ id: refund.id })
    .from(refund)
    .where(and(eq(refund.provider, pago.provider!), inArray(refund.providerRef, partes.map((p) => p.id))))
    .limit(1);
  return r !== undefined;
}
