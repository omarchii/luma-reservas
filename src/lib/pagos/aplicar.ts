import { and, asc, eq, gt, inArray, isNotNull, like, ne, or, sql } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { gatewayEvent, payment, paymentAttempt, refund, sale, saleLine, student, type MotivoRechazo, type Provider } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { lockClasses, lockStudentRow } from '@/lib/booking/core';
import { TOPE_RECHAZOS_HORA, VENTANA_TOPES_MS } from '@/lib/compra/estado';
import { otrasComprasPagadas } from '@/lib/compra/otra-compra';
import { avisarCompraTx, avisoDeCompra, reservarAlPagarTx } from '@/lib/compra/reservar';
import { bloquearPagos, bloquearReembolsos, bloquearVentas, type PaymentRow, type RefundRow } from '@/lib/dinero/candados';
import { candadoMuestraDeVentaTx, entregarVentaTx } from '@/lib/dinero/entrega';
import { cancelarReciboTx, emitirReciboDevolucionTx, reciboVigente } from '@/lib/dinero/recibo';
import { aRevisarTx } from '@/lib/dinero/revisar';
import { formatMXN } from '@/lib/formato-dinero';
import { marcaAlVencer, type VencidoPorCancelar } from '@/lib/pagos/cobrar';
import { motivoGuardado, sinMarcaDeCorreo } from '@/lib/pagos/correo-marca';
import { NOTAS_AVISO, NOTA_VARIOS_CARGOS, cargosDeLaNota, notaDeVariosCargos } from '@/lib/pagos/notas-aviso';
import type { AvisoNormalizado, DetallePago, EstadoCobro } from '@/lib/pagos/tipos';
import { isUuid } from '@/lib/validation';

/*
 * Aplicar un aviso de la pasarela (spec del dinero, §7). Lo llama E3 en la transacción que empieza bloqueando la fila de
 * `gateway_event`; aquí, los candados de la §9 en su orden (la clase de la compra en línea —3b, N1—, alumna, el celular si
 * la venta trae muestra —spec 3b §7—, ventas, pagos, reembolsos; el folio, al final, en el recibo), siempre leyendo primero
 * sin candado lo que toca y decidiendo con lo que se volvió a leer bajo candado. Nada habla con la pasarela aquí.
 * «Lo que no cuadra nunca se ignora» (I8): `ignorado` es solo para lo ya aplicado, `otro` sin dinero, o un cobro que ya no
 * está pendiente (carrera 4).
 */

export type ResultadoAviso = {
  result: 'aplicado' | 'ignorado' | 'no_cuadra';
  paymentId?: string;
  refundId?: string;
  note?: string;
  /** Va a «Por revisar» aunque el aviso se haya aplicado (`conVariosCargos`). Uno `no_cuadra` va siempre. */
  aRevisar?: true;
  /**
   * Pagos que este aviso dejó `vencido` y marcados (el cobro nuevo de un reintento, o el del quinto rechazo de la hora), con
   * lo que tenían anotado antes de vencer: quien llama cancela su cobro al terminar con `cancelarVencido`, que quita la
   * marca solo si la pasarela confirma (K2).
   */
  porCancelar?: VencidoPorCancelar[];
};

export { NOTAS_AVISO };

/** `eventoGuardadoId`: la fila de `gateway_event` del aviso (E3, `procesar`), para el renglón de `payment_attempt` (3b). */
type Entrada = { proveedor: Provider; aviso: AvisoNormalizado; confirmado: EstadoCobro | null; eventoGuardadoId?: string };
type Ids = { paymentId?: string; refundId?: string };
const noCuadra = (note: string, ids: Ids = {}): ResultadoAviso => ({ result: 'no_cuadra', note, ...ids });
const ignorado = (note: string, ids: Ids = {}): ResultadoAviso => ({ result: 'ignorado', note, ...ids });
const SISTEMA = { kind: 'sistema' } as const;

/** El nombre de quien compró, para la bitácora: el de la alumna, o el que se anotó en la venta. Provisional si no hay ninguno. */
export async function quienDe(tx: DbOrTx, v: { studentId: string | null; buyerName: string | null }): Promise<string> {
  if (v.studentId) {
    const [s] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, v.studentId));
    if (s) return `${s.name} ${s.lastName}`.trim();
  }
  return v.buyerName?.trim() || 'quien compró';
}

/**
 * El pago del aviso, de esa pasarela, por su referencia y por nuestro id (`pagoId`). Si las dos dicen pagos distintos,
 * ninguno (no cuadra). Sin candado: es el «leer primero». Lo usa también E3 para anotar el pago de un aviso en `error`.
 */
export async function buscarPago(tx: DbOrTx, proveedor: Provider, referencia: string | null, pagoId: string | null): Promise<PaymentRow | null> {
  const [porRef] = referencia ? await tx.select().from(payment).where(and(eq(payment.provider, proveedor), eq(payment.providerRef, referencia))) : [];
  const [porId] = pagoId && isUuid(pagoId) ? await tx.select().from(payment).where(and(eq(payment.id, pagoId.toLowerCase()), eq(payment.provider, proveedor))) : [];
  if (porRef && porId && porRef.id !== porId.id) return null;
  return porRef ?? porId ?? null;
}

/** `reembolso.externo` y `contracargo` (spec §7): nunca cambian nada solos; quedan `no_cuadra` y E3 los manda a «Por revisar». */
async function soloPorRevisarTx(tx: Tx, { proveedor, aviso }: Entrada): Promise<ResultadoAviso> {
  const pago = await buscarPago(tx, proveedor, aviso.referencia, aviso.pagoId);
  return noCuadra(aviso.tipo === 'contracargo' ? NOTAS_AVISO.contracargo : NOTAS_AVISO.externo, pago ? { paymentId: pago.id } : {});
}

/**
 * De lo que el conductor dice de la tarjeta, solo lo que la spec deja guardar (§2, regla 5): la marca, los últimos 4
 * dígitos, la cartera y los meses, y cada uno con su forma. `DetallePago` es solo un tipo: un campo de más (el número, el
 * código) o el número en el lugar de los últimos 4 nunca llega a la base. Las mismas formas que copia el recibo
 * (`detalleSchema` de dinero/recibo.ts). Sin nada que guardar: null.
 */
function detalleQueSeGuarda(d: DetallePago | null | undefined): DetallePago | null {
  if (!d || typeof d !== 'object') return null;
  const x = d as Record<string, unknown>;
  const out: DetallePago = {};
  if (typeof x.marca === 'string' && x.marca.length >= 1 && x.marca.length <= 40) out.marca = x.marca;
  if (typeof x.ultimos4 === 'string' && /^\d{4}$/.test(x.ultimos4)) out.ultimos4 = x.ultimos4;
  if (x.cartera === 'apple_pay' || x.cartera === 'google_pay') out.cartera = x.cartera;
  if (typeof x.meses === 'number' && Number.isInteger(x.meses) && x.meses >= 1 && x.meses <= 48) out.meses = x.meses;
  return Object.keys(out).length ? out : null;
}

/**
 * ¿Ya hay un aviso guardado de que el dinero de este pago salió: una devolución por fuera, un contracargo, o uno del cobro que
 * no cuadró por eso (`NOTAS_AVISO.yaSalio`)? Cuenta aunque Gerencia ya lo haya revisado: el dinero salió igual.
 */
async function yaSeSabeQueSalio(tx: Tx, paymentId: string): Promise<boolean> {
  const [g] = await tx
    .select({ id: gatewayEvent.id })
    .from(gatewayEvent)
    .where(and(eq(gatewayEvent.paymentId, paymentId), or(inArray(gatewayEvent.type, ['reembolso.externo', 'contracargo']), eq(gatewayEvent.note, NOTAS_AVISO.yaSalio))))
    .limit(1);
  return !!g;
}

/** La suma de lo pagado que cubre la venta (sin los pagos de más). */
async function pagadoSinExceso(tx: Tx, saleId: string): Promise<number> {
  const [r] = await tx
    .select({ suma: sql<number>`coalesce(sum(${payment.amountCents}), 0)::int` })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), eq(payment.status, 'pagado'), eq(payment.excess, false)));
  return Number(r?.suma ?? 0);
}

/**
 * `cobro.pagado` y `spei.recibido` (spec §7): el pago `pendiente`, `fallido` o `vencido` pasa a `pagado` con la hora del
 * cobro (3b §6.2). Si su venta estaba `abierta`, `vencida` o `cancelada` y queda cubierta: venta `pagada`, el otro pago
 * pendiente (un reintento) `vencido` y en `porCancelar`, y entrega (D3, modo `pasarela`), salvo la cancelada con otra
 * compra en línea pagada (T1): pago de más; igual la vencida (M5). Si ya estaba `pagada` o `anulada`: pago de más (B2), con `excess`, a «Por
 * revisar», sin entregar otra vez. Lo que no cuadra no cambia nada; tampoco el pago de un aviso en `error` que Gerencia
 * ya cerró con «Ya lo revisé» (spec §7, paso 5), ni un cobro que la pasarela dice ya devuelto o con contracargo (`yaSalio`).
 * Del 3b (N1): si la venta pidió una clase, esa clase se bloquea antes que la alumna y, entregado el paquete sin problema,
 * se reserva (`reservarAlPagarTx`, spec 3b §6.2); luego el aviso que toque (§6.7, `avisarCompraTx`).
 * De una alumna que ya se borró (2026-12-22): el pago y la venta quedan `pagado` y `pagada`, sin entregar ni reservar y sin
 * aviso (su cuenta quedó inactiva), y sale en «Por revisar».
 */
async function cobroPagadoTx(tx: Tx, { proveedor, aviso, confirmado }: Entrada, now: Date, spei: boolean): Promise<ResultadoAviso> {
  if (!confirmado) throw new Error(`aplicarAvisoTx: un ${aviso.tipo} llegó sin confirmar con la pasarela.`);
  // Leer primero (sin candado)…
  const visto = await buscarPago(tx, proveedor, aviso.referencia ?? confirmado.referencia, aviso.pagoId);
  if (!visto) return noCuadra(spei ? NOTAS_AVISO.speiSinPago : NOTAS_AVISO.sinPago);
  if (spei && visto.method !== 'spei') return noCuadra(NOTAS_AVISO.speiSinPago, { paymentId: visto.id });
  const [deVenta] = await tx.select({ studentId: sale.studentId, classId: sale.classId }).from(sale).where(eq(sale.id, visto.saleId));
  // …bloquear después, en el orden de la §9 y de la spec 3b §7 (la clase de la compra —3b, nuevo—, alumna, celular si trae
  // muestra, ventas, pagos), y decidir con lo que se volvió a leer. `class_id` es fijo desde que nace la venta (G1): no hay
  // que volver a leerla.
  if (deVenta?.classId) await lockClasses(tx, [deVenta.classId]);
  if (deVenta?.studentId) {
    await lockStudentRow(tx, deVenta.studentId); // sin exigir cuenta activa: el paquete es suyo igual (menos el de una borrada: `entregarVentaTx`)
    await candadoMuestraDeVentaTx(tx, visto.saleId, deVenta.studentId); // D3; revisión del dinero, 5
  }
  const venta = (await bloquearVentas(tx, [visto.saleId])).get(visto.saleId)!;
  // Con la venta bloqueada nadie crea otro pago suyo (E4 la bloquea antes): los pendientes de ahora son los que hay.
  const otros = await tx
    .select({ id: payment.id })
    .from(payment)
    .where(and(eq(payment.saleId, venta.id), eq(payment.status, 'pendiente'), ne(payment.id, visto.id)));
  const bloqueados = await bloquearPagos(tx, [visto.id, ...otros.map((o) => o.id)]);
  const pago = bloqueados.get(visto.id)!;
  const ids = { paymentId: pago.id };

  const refs = [pago.providerRef, aviso.referencia, confirmado.referencia].filter((r): r is string => !!r);
  // Solo el mismo cobro se ignora: otro cobro (otra referencia) sobre el mismo pago ya pagado es dinero que no cuadra (§7).
  if (pago.status === 'pagado') return new Set(refs).size > 1 ? noCuadra(NOTAS_AVISO.otraReferencia, ids) : ignorado(NOTAS_AVISO.yaPagado, ids);
  if (confirmado.estado !== 'pagado') return noCuadra(NOTAS_AVISO.noConfirma, ids);
  if (confirmado.montoCents !== pago.amountCents || (aviso.montoCents !== null && aviso.montoCents !== pago.amountCents)) return noCuadra(NOTAS_AVISO.monto, ids);
  if (confirmado.moneda?.toUpperCase() !== 'MXN' || (aviso.moneda !== null && aviso.moneda.toUpperCase() !== 'MXN')) return noCuadra(NOTAS_AVISO.moneda, ids);
  if (refs.length === 0) return noCuadra(NOTAS_AVISO.sinReferencia, ids);
  if (new Set(refs).size > 1) return noCuadra(NOTAS_AVISO.otraReferencia, ids);

  // «Ya lo revisé» sobre un aviso en `error` de este pago: Gerencia ya lo resolvió a mano, y corregir después el programa
  // no debe volver a entregar (spec §7, paso 5). E3 le anota el pago al aviso cuando falla (`anotarError`). Solo cuentan
  // los avisos que meten dinero: un rechazo o un vencido cerrado a mano no dice nada de este cobro.
  const [aMano] = await tx
    .select({ id: gatewayEvent.id })
    .from(gatewayEvent)
    .where(
      and(
        eq(gatewayEvent.paymentId, pago.id),
        inArray(gatewayEvent.type, ['cobro.pagado', 'spei.recibido']),
        eq(gatewayEvent.result, 'error'),
        isNotNull(gatewayEvent.processedAt),
      ),
    )
    .limit(1);
  if (aMano) return noCuadra(NOTAS_AVISO.resueltoAMano, ids);

  // Spec 3 §7 (2026-12-20, respuestas del usuario A1 y M5): el pago tardío de una compra que se canceló porque ella empezó
  // otra, o que se dejó vencer, cuando otra compra en línea suya ya se pagó, no se entrega: es pago de más
  // y va a «Por revisar» para que Gerencia lo devuelva desde Conekta. Sin otra pagada, se entrega como siempre.
  // Qué otra compra cuenta, y desde cuándo, lo dice `otrasComprasPagadas` (la misma que lee la pantalla de la alumna).
  // Sin cubrir, anotado (spec 3 §7): el orden contrario (esta se aplica antes de que se pague la otra) entrega las dos, y
  // también si la que gana empezó antes que esta y que la que la canceló.
  const cerradaConOtraPagada = (await otrasComprasPagadas(tx, [venta])).has(venta.id);
  const deMas = venta.status === 'pagada' || venta.status === 'anulada' || cerradaConOtraPagada;
  // El cobro sí pasó, pero la pasarela dice que ya se devolvió (todo o una parte) o que tiene un contracargo: se perdió su
  // aviso, o llegó después (q4a-lista-dia-de-llaves.md, §E). No se entrega con un dinero que ya no está: «Por revisar». El
  // de más sigue su camino: no entrega nada, y `anotarDevueltoFuera` lo necesita anotado para cuadrarlo.
  // Tampoco si la respuesta no lo dice y aquí ya se sabe: no está escrito que la consulta refleje lo que la pasarela acaba de
  // avisar, y el aviso pudo entrar mientras contestaba.
  if (!deMas && (confirmado.yaSalio || (await yaSeSabeQueSalio(tx, pago.id)))) return noCuadra(NOTAS_AVISO.yaSalio, ids);
  if (!deMas && (await pagadoSinExceso(tx, venta.id)) + pago.amountCents !== venta.totalCents) return noCuadra(NOTAS_AVISO.noCubre, ids);

  // `aviso.cobradoEn` puede venir ya con el `received_at` del aviso (E3 pasa `aviso.cobradoEn ?? g.receivedAt`): si la
  // pasarela no da la suya (ni en la confirmación ni en el aviso), `paid_at` es la hora en que llegó el aviso, también en
  // los reintentos del reloj, y no la de la vuelta que lo aplica.
  const pagadoEn = confirmado.cobradoEn ?? aviso.cobradoEn ?? now;
  const detalle = detalleQueSeGuarda(confirmado.detalle ?? aviso.detalle);
  await tx
    .update(payment)
    .set({
      status: 'pagado',
      paidAt: pagadoEn,
      excess: deMas,
      ...(pago.providerRef ? {} : { providerRef: refs[0] }),
      ...(pago.detail == null && detalle ? { detail: detalle } : {}),
      ...sinMarcaDeCorreo(pago),
    })
    .where(eq(payment.id, pago.id));
  const quien = await quienDe(tx, venta);

  if (deMas) {
    await aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: pago.id, saleId: venta.id });
    await logAudit(tx, { actorId: null, action: 'venta.pago_de_mas', entity: 'venta', entityId: venta.id, summary: `Llegó un pago de más de ${formatMXN(pago.amountCents)} de ${quien}` });
    return { result: 'aplicado', ...ids };
  }

  await tx.update(sale).set({ status: 'pagada', paidAt: pagadoEn }).where(eq(sale.id, venta.id));
  const porCancelar: VencidoPorCancelar[] = [];
  for (const p of bloqueados.values()) {
    if (p.id === pago.id || p.status !== 'pendiente') continue;
    // Marcado en esta misma transacción si su cobro pudo enseñarse (K2, como el reloj y «Intentar otra vez»): la venta ya
    // quedó pagada y ese cobro sigue vivo allá hasta que la pasarela confirme su cancelación; si se paga, es pago de más.
    await tx.update(payment).set({ status: 'vencido', closedAt: now, ...marcaAlVencer(p) }).where(eq(payment.id, p.id));
    porCancelar.push({ id: p.id, antes: p.gatewayState });
  }
  const entrega = await entregarVentaTx(tx, { saleId: venta.id, modo: 'pasarela', actor: SISTEMA }, now);
  // 3b §6.2: con el paquete entregado, la clase que apartó. Con la entrega con problema no se reserva: el lugar se queda al
  // reloj. Nunca deshace el cobro ni el paquete.
  const ventaCerrada = venta.status === 'vencida' || venta.status === 'cancelada'; // como estaba al bloquearla
  const reserva =
    entrega.sinEntregar === 0 && deVenta?.classId && venta.studentId
      ? await reservarAlPagarTx(tx, { saleId: venta.id, studentId: venta.studentId, paidAt: pagadoEn }, now)
      : null;
  if (venta.studentId && venta.channel === 'en_linea') {
    const [cuenta] = await tx.select({ active: student.active }).from(student).where(eq(student.id, venta.studentId));
    const cual = avisoDeCompra({ sinEntregar: entrega.sinEntregar, reserva, ventaCerrada, pagadoEn, cuentaActiva: !!cuenta?.active }, now);
    // Con la clase reservada, «Reserva confirmada» siempre (R21): sola si fue a tiempo, además de «Tu pago quedó» si fue tarde.
    if (cual) await avisarCompraTx(tx, { studentId: venta.studentId, saleId: venta.id, cual, ...(reserva?.reservada ? { bookingId: reserva.bookingId } : {}) });
  }
  const nombres = (await tx.select({ name: saleLine.name }).from(saleLine).where(eq(saleLine.saleId, venta.id)).orderBy(asc(saleLine.position))).map((l) => l.name);
  await logAudit(tx, {
    actorId: null,
    action: 'venta.pago_en_linea',
    entity: 'venta',
    entityId: venta.id,
    summary: `${quien} pagó ${nombres.join(', ')} ${spei ? 'por SPEI' : 'en línea'} · ${formatMXN(pago.amountCents)}${entrega.sinEntregar > 0 ? ' · sin entregar: queda por revisar' : ''}`,
  });
  return { result: 'aplicado', ...ids, ...(porCancelar.length ? { porCancelar } : {}) };
}

/**
 * `cobro.rechazado`, `cobro.fallido` y `cobro.vencido` (spec §7; plan del 3a, Ajustes S4; spec 3b §11.7): solo mueven un pago
 * `pendiente`; uno que ya no lo está no retrocede (carrera 4: `ignorado`). Un rechazo deja el pago `pendiente` para otro
 * intento y guarda su motivo; el fallido lo cierra con el suyo; el vencido lo cierra. Del 3b: el rechazo y el fallido dejan
 * su renglón en `payment_attempt` (con la fila del aviso y su intento, `anotarRechazoTx`) y `gateway_state = 'rechazado'`;
 * al quinto rechazo de la última hora el pago vence y su cobro se cancela después de la transacción (`porCancelar`): el
 * lugar sigue, y el pago queda marcado `sin_respuesta` hasta que se confirme la cancelación (`cancelarVencido`). La alumna se
 * bloquea antes que la venta (spec 3 §9): dos avisos a la vez no cuentan sus rechazos a medias.
 * Caso 43 (F1, Fable 1): el `cobro.rechazado` de un pago ya `vencido` (lo venció «Intentar otra vez», con o sin consulta)
 * o `fallido` (el `order.declined` de ese mismo rechazo llegó antes: duda 6) deja igual su renglón, que no se repite si la
 * consulta o el otro aviso ya lo contaron, y sigue `ignorado`. Un `cobro.fallido` tardío, solo con su intento (F1,
 * segunda vuelta, hallazgo 2): sin él puede ser la cancelación que pedimos nosotros (`order.canceled`), no un rechazo.
 * Con la lista entera de cargos rechazados (`aviso.rechazos`, hallazgo 3) se anota uno por cada uno.
 */
async function cobroSinPagarTx(tx: Tx, { proveedor, aviso, eventoGuardadoId }: Entrada, now: Date): Promise<ResultadoAviso> {
  const visto = await buscarPago(tx, proveedor, aviso.referencia, aviso.pagoId);
  if (!visto) return noCuadra(NOTAS_AVISO.sinPago);
  // Leer primero (sin candado), bloquear después: alumna, ventas, pagos (spec 3 §9).
  const [deVenta] = await tx.select({ studentId: sale.studentId }).from(sale).where(eq(sale.id, visto.saleId));
  if (deVenta?.studentId) await lockStudentRow(tx, deVenta.studentId); // sin exigir cuenta activa, como cobroPagadoTx
  await bloquearVentas(tx, [visto.saleId]);
  const pago = (await bloquearPagos(tx, [visto.id])).get(visto.id)!;
  const ids = { paymentId: pago.id };
  const otraReferencia = !!aviso.referencia && !!pago.providerRef && aviso.referencia !== pago.providerRef;
  // 3b §11.7: cada rechazo cuenta, aun sin motivo (`payment_attempt.failure_code` no admite vacío: 'tecnico'). Sin alumna
  // no hay a quién contárselo; el pago cambia igual.
  const rechazos = deVenta?.studentId && aviso.tipo !== 'cobro.vencido' ? rechazosDelAviso(aviso, pago.id, deVenta.studentId, eventoGuardadoId ?? null) : [];
  if (pago.status !== 'pendiente') {
    // Sobre un pago que ya no está pendiente (salvo `pagado`: carrera 4, nunca cuenta) se anota igual el rechazo nuevo y la
    // llave quita el que ya contaron la consulta u otro aviso. El `cobro.rechazado`, siempre: es un intento que no pasó.
    // El `cobro.fallido`, solo con su intento (F1, segunda vuelta, hallazgo 2): `conekta-traduce` se lo pone solo si el
    // último cargo fue rechazado, o sea un rechazo de verdad (si Conekta manda solo `order.declined` y el pago venció antes
    // de que alguien viera el rechazo, sin esto contaría 0). Sin intento, un `cobro.fallido` tardío no cuenta: puede ser la
    // cancelación que pedimos nosotros (`order.canceled` de un pago que vencimos), no un rechazo.
    const cuentan = aviso.tipo === 'cobro.rechazado' ? rechazos : aviso.tipo === 'cobro.fallido' ? rechazos.filter((r) => r.intento !== null) : [];
    if (cuentan.length && !otraReferencia && pago.status !== 'pagado' && (await anotarRechazosTx(tx, cuentan, now))) {
      // Con él llegó al quinto de la hora (hallazgo de Fable, F1): se cierra a la quinta aunque haya caído en un pago que ya
      // no está pendiente; el pendiente vivo de la venta vence aquí, y su cobro se cancela después (`porCancelar`).
      const porCancelar = await vencerPendientesAlTopeTx(tx, pago.saleId, now);
      if (porCancelar.length) return { ...ignorado(NOTAS_AVISO.noPendiente, ids), porCancelar };
    }
    return ignorado(NOTAS_AVISO.noPendiente, ids);
  }
  if (otraReferencia) return noCuadra(NOTAS_AVISO.otraReferencia, ids);
  const referencia = pago.providerRef || !aviso.referencia ? {} : { providerRef: aviso.referencia };
  const motivo = aviso.codigoFallo ?? motivoGuardado(pago); // sin motivo nuevo se queda el que tenía, como en el 3a (la marca del correo no es uno)
  if (aviso.tipo === 'cobro.vencido') {
    await tx.update(payment).set({ status: 'vencido', closedAt: now, ...referencia, ...sinMarcaDeCorreo(pago) }).where(eq(payment.id, pago.id));
    return { result: 'aplicado', ...ids };
  }
  const alTope = rechazos.length ? await anotarRechazosTx(tx, rechazos, now) : false;
  // Una consulta ya dijo que se cobró y no se pudo anotar: el rechazo cuenta, pero no abre la puerta a otro cobro (como en
  // `consultarPago`). El quinto por `cobro.rechazado` sigue abajo: vence marcado.
  if ((aviso.tipo === 'cobro.fallido' || !alTope) && (await consultaPagada(tx, proveedor, pago.id))) {
    await tx.update(payment).set({ gatewayState: 'en_proceso', ...referencia }).where(eq(payment.id, pago.id));
    return { result: 'aplicado', ...ids };
  }
  if (aviso.tipo === 'cobro.fallido') {
    await tx.update(payment).set({ status: 'fallido', closedAt: now, failureCode: motivo, gatewayState: 'rechazado', ...referencia }).where(eq(payment.id, pago.id));
    return { result: 'aplicado', ...ids };
  }
  // cobro.rechazado
  if (alTope) {
    // El quinto de la hora: vence y queda marcado `sin_respuesta` en esta misma transacción, como el de la consulta
    // (decisión 16; F1, segunda vuelta, hallazgo 4): su cobro sigue vivo allá hasta que la pasarela confirme la
    // cancelación, que pide E3 después (`cancelarVencido`, la misma que usa la consulta) y solo ella quita la marca, de
    // vuelta a `rechazado` (lo que tenía sin la marca). Sin referencia también queda marcado: su cobro sigue vivo allá.
    await tx.update(payment).set({ status: 'vencido', closedAt: now, failureCode: motivo, gatewayState: 'sin_respuesta', ...referencia }).where(eq(payment.id, pago.id));
    return { result: 'aplicado', ...ids, porCancelar: [{ id: pago.id, antes: 'rechazado' }] };
  }
  // Sin nada nuevo que escribir no hay UPDATE (uno en vano dispara los revisores del pago).
  if (motivo !== pago.failureCode || pago.gatewayState !== 'rechazado' || 'providerRef' in referencia) {
    await tx.update(payment).set({ failureCode: motivo, gatewayState: 'rechazado', ...referencia }).where(eq(payment.id, pago.id));
  }
  return { result: 'aplicado', ...ids };
}

/**
 * Caso 43 (spec 3b §11.7: se cierra a la quinta; hallazgo de Fable, F1): el quinto rechazo de la hora cayó sobre un pago
 * que ya no está pendiente (la pieza vieja de uno que venció «Intentar otra vez»), por aviso o por consulta, y la venta
 * tiene otro pendiente con su pieza abierta. Ese pendiente vence aquí, marcado en la misma transacción como todo pago que
 * se vence con su cobro quizá enseñado (`marcaAlVencer`), y quien llama cancela su cobro después de la transacción con
 * `cancelarVencido` (`antes`: lo que tenía anotado, leído de la fila bloqueada). Quien llama ya bloqueó la alumna y la venta
 * (spec 3 §9); aquí se bloquean después sus pagos pendientes y se vuelven a leer. Nada habla con la pasarela aquí.
 */
export async function vencerPendientesAlTopeTx(tx: Tx, saleId: string, now: Date): Promise<VencidoPorCancelar[]> {
  const vistos = await tx.select({ id: payment.id }).from(payment).where(and(eq(payment.saleId, saleId), eq(payment.status, 'pendiente')));
  if (vistos.length === 0) return [];
  const porCancelar: VencidoPorCancelar[] = [];
  for (const p of (await bloquearPagos(tx, vistos.map((x) => x.id))).values()) {
    if (p.status !== 'pendiente') continue;
    await tx.update(payment).set({ status: 'vencido', closedAt: now, ...marcaAlVencer(p) }).where(eq(payment.id, p.id));
    porCancelar.push({ id: p.id, antes: p.gatewayState });
  }
  return porCancelar;
}

/** El intento de una consulta que no dice cuál fue (`payment_attempt.attempt_ref`): uno por pago (caso 43). */
export const INTENTO_SIN_NOMBRE_DE_CONSULTA = 'consulta';

/** Un rechazo para `anotarRechazoTx`. `intento`: el de la pasarela, o null si no lo dijo. */
export type RechazoVisto = { paymentId: string; studentId: string; failureCode: MotivoRechazo; intento: string | null; gatewayEventId: string | null };

/**
 * Anota un rechazo **una sola vez** y dice si con él la alumna ya llegó al tope de la hora (`TOPE_RECHAZOS_HORA`). Lo usan
 * el aviso (`cobroSinPagarTx`) y la consulta (`consultarPago`, K2), con la alumna, la venta y el pago ya bloqueados en ese
 * orden (spec 3 §9). La llave del rechazo es su pago y su intento (`payment_attempt_ref_idx`, caso 43): el cargo de la
 * pasarela (Conekta: el `id` del cargo; el simulado: el suyo), así que la consulta y su aviso, o el `charge.declined` y
 * el `order.declined` del mismo cargo (duda 6, no se sabe si Conekta manda los dos), cuentan 1 en cualquier orden, y dos
 * intentos del mismo pago (el checkout de Conekta admite reintentos: `max_failed_retries`, investigación renglón 4)
 * cuentan 2. Sin intento: el aviso se separa por su fila de `gateway_event` (como antes) y la consulta cuenta uno por
 * pago (`INTENTO_SIN_NOMBRE_DE_CONSULTA`). Si la pasarela da el intento en un lado y no en el otro, cuenta de más: el lado
 * seguro del tope (frena antes, nunca deja pasar más de 5). Lo mismo **sin intento en ningún lado** (F1, segunda vuelta,
 * hallazgo 5): el mismo rechazo deja dos renglones, el del aviso (`attempt_ref` NULL, con su `gateway_event`) y el de la
 * consulta (`'consulta'`); y `order.declined` + `charge.declined` del mismo cargo sin intento cuentan 2. Frena antes,
 * nunca deja pasar de 5; que Conekta dé el `id` del cargo en los dos avisos y en la consulta no está escrito y lo mira
 * Q4a. El conteo es el de `rechazosUltimaHora` (K1): renglones.
 */
export async function anotarRechazoTx(tx: Tx, r: RechazoVisto, now: Date): Promise<boolean> {
  return anotarRechazosTx(tx, [r], now);
}

/**
 * Varios rechazos de la misma alumna a la vez (la lista entera de cargos rechazados de una orden, caso 43; F1, segunda
 * vuelta, hallazgo 3), cada uno con su llave, como `anotarRechazoTx`; dice si con ellos llegó al tope. Solo uno lleva la
 * fila del aviso (`gateway_event_id` es único): quien arma la lista se la deja al suyo.
 */
export async function anotarRechazosTx(tx: Tx, rs: RechazoVisto[], now: Date): Promise<boolean> {
  if (rs.length === 0) throw new Error('anotarRechazosTx: sin rechazos que anotar.');
  const studentId = rs[0].studentId;
  if (rs.some((r) => r.studentId !== studentId)) throw new Error('anotarRechazosTx: rechazos de alumnas distintas.');
  await tx
    .insert(paymentAttempt)
    .values(rs.map((r) => ({ paymentId: r.paymentId, studentId: r.studentId, failureCode: r.failureCode, gatewayEventId: r.gatewayEventId, attemptRef: r.intento, createdAt: now })))
    .onConflictDoNothing();
  return (await rechazosDeLaHoraTx(tx, studentId, now)) >= TOPE_RECHAZOS_HORA;
}

/**
 * Los rechazos que deja un aviso: con la lista entera (`aviso.rechazos`), uno por cargo rechazado con su id (sin repetir
 * llaves), y el suyo lleva la fila del aviso; sin lista, solo el suyo, con o sin intento (como antes). Con la lista y sin
 * intento propio (el último cargo no fue un rechazo: la orden se canceló o venció después), no se suma un renglón sin
 * llave: la lista ya dice cuáles fueron los rechazos.
 */
function rechazosDelAviso(aviso: AvisoNormalizado, paymentId: string, studentId: string, gatewayEventId: string | null): RechazoVisto[] {
  const propio: RechazoVisto = { paymentId, studentId, failureCode: aviso.codigoFallo ?? 'tecnico', intento: aviso.intento ?? null, gatewayEventId };
  const lista = aviso.rechazos ?? [];
  if (lista.length === 0) return [propio];
  const vistos = new Set<string>();
  const out: RechazoVisto[] = [];
  for (const r of lista) {
    if (vistos.has(r.intento)) continue;
    vistos.add(r.intento);
    const esElPropio = r.intento === aviso.intento;
    out.push({ paymentId, studentId, failureCode: esElPropio ? propio.failureCode : r.codigoFallo, intento: r.intento, gatewayEventId: esElPropio ? gatewayEventId : null });
  }
  if (propio.intento && !vistos.has(propio.intento)) out.push(propio);
  return out;
}

/**
 * 3b §11.7: los rechazos de la alumna en la última hora, con el mismo corte que `rechazosUltimaHora` (K1):
 * `created_at > now − VENTANA_TOPES_MS`, estricto. Aquí y no importado de K1 porque N1 y K1 van en la misma tanda; la prueba
 * del borde está en las dos. Se cuenta con la alumna bloqueada.
 */
async function rechazosDeLaHoraTx(tx: Tx, studentId: string, now: Date): Promise<number> {
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(paymentAttempt)
    .where(and(eq(paymentAttempt.studentId, studentId), gt(paymentAttempt.createdAt, new Date(now.getTime() - VENTANA_TOPES_MS))));
  return Number(r?.n ?? 0);
}

/**
 * `cobro.en_proceso` (3b §5.6 y §6.6): el banco sigue revisando. Solo se anota en el pago (`gateway_state = 'en_proceso'`),
 * también en uno ya `vencido` (la venta venció mientras su banco revisaba: así el seguimiento, N2, lo sigue consultando). Uno
 * pagado se ignora (`yaPagado`); uno `fallido` o `anulado` ya no está en proceso (`noPendiente`). Con las mismas revisiones
 * que `cobroSinPagarTx`: la referencia, su anotación y los candados en orden.
 */
async function cobroEnProcesoTx(tx: Tx, { proveedor, aviso }: Entrada): Promise<ResultadoAviso> {
  const visto = await buscarPago(tx, proveedor, aviso.referencia, aviso.pagoId);
  if (!visto) return noCuadra(NOTAS_AVISO.sinPago);
  const [deVenta] = await tx.select({ studentId: sale.studentId }).from(sale).where(eq(sale.id, visto.saleId));
  if (deVenta?.studentId) await lockStudentRow(tx, deVenta.studentId);
  await bloquearVentas(tx, [visto.saleId]);
  const pago = (await bloquearPagos(tx, [visto.id])).get(visto.id)!;
  const ids = { paymentId: pago.id };
  if (pago.status === 'pagado') return ignorado(NOTAS_AVISO.yaPagado, ids);
  if (pago.status !== 'pendiente' && pago.status !== 'vencido') return ignorado(NOTAS_AVISO.noPendiente, ids);
  if (aviso.referencia && pago.providerRef && aviso.referencia !== pago.providerRef) return noCuadra(NOTAS_AVISO.otraReferencia, ids);
  const referencia = pago.providerRef || !aviso.referencia ? {} : { providerRef: aviso.referencia };
  if (pago.gatewayState !== 'en_proceso' || 'providerRef' in referencia) {
    await tx.update(payment).set({ gatewayState: 'en_proceso', ...referencia, ...sinMarcaDeCorreo(pago) }).where(eq(payment.id, pago.id));
  }
  return { result: 'aplicado', ...ids };
}

/** El aviso `consulta:<pago>`: solo existe si una consulta dijo que ese pago se cobró (`aplicarConsulta`). */
export async function consultaPagada(tx: Tx, proveedor: Provider, pagoId: string): Promise<{ processedAt: Date | null } | undefined> {
  const [consulta] = await tx
    .select({ processedAt: gatewayEvent.processedAt })
    .from(gatewayEvent)
    .where(and(eq(gatewayEvent.provider, proveedor), eq(gatewayEvent.eventId, `consulta:${pagoId}`)));
  return consulta;
}

/**
 * La pasarela dice que se pagó y el pago no quedó `pagado`: la base o el programa fallaron, no cuadró, o ella no contestó al
 * confirmar su aviso. Uno `pendiente` queda `en_proceso` («no se sabe, y pudo cobrarse»): con lo de antes (el `no_pagado` del
 * sondeo, un rechazo o nada) volvería «Pagar» sobre una orden que pudo cobrarse, y no se sabe si la pasarela aceptaría otro
 * cargo ahí. No `sin_respuesta`: ese le deja la tarjeta a quien la está escribiendo en otro aparato (R29). Otro estado no se toca.
 * Con su referencia si no la tenía (pregunta 7): sin ella, el reloj pediría otro cobro para este pago. `checkedAt`: solo si
 * viene de una consulta. `cobrado`: la pasarela lo confirmó; entonces uno ya `vencido` sin marca también la lleva, o su compra
 * cerrada diría que no se le cobró nada. Candados: venta, luego pago (spec 3 §9). Da el pago como estaba, ya bloqueado.
 */
export async function quedaEnProcesoTx(tx: Tx, o: { saleId: string; paymentId: string; referencia: string | null; cobrado?: boolean; checkedAt?: Date }): Promise<PaymentRow | undefined> {
  await bloquearVentas(tx, [o.saleId]);
  const pago = (await bloquearPagos(tx, [o.paymentId])).get(o.paymentId);
  const sinMarca = pago?.gatewayState !== 'en_proceso' && pago?.gatewayState !== 'sin_respuesta';
  if (o.cobrado && pago?.status === 'vencido' && sinMarca) await tx.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, pago.id));
  if (pago?.status !== 'pendiente') return pago;
  const hallada = pago.providerRef === null && o.referencia ? { providerRef: o.referencia } : {};
  await tx
    .update(payment)
    .set({ gatewayState: 'en_proceso', ...(o.checkedAt && { checkedAt: o.checkedAt }), ...hallada, ...sinMarcaDeCorreo(pago) })
    .where(eq(payment.id, pago.id));
  return pago;
}

/**
 * Los cargos de este cobro que cobraron: los que dice la consulta y el del aviso (`charge.paid`), por si la consulta todavía no lo
 * refleja. Uno sin id cuenta como otro («sin id 1», «sin id 2»), salvo el del aviso: puede ser el mismo.
 */
function cargosCobrados(aviso: AvisoNormalizado, confirmado: EstadoCobro | null): string[] {
  const cobrados = confirmado?.cargosCobrados ?? [];
  const conId = new Set(cobrados.filter((id) => id !== null));
  const sinId = cobrados.filter((id) => id === null).map((_, i) => `sin id ${i + 1}`);
  if (aviso.cargoCobrado && sinId.length === 0) conId.add(aviso.cargoCobrado);
  return [...conId, ...sinId];
}

/** El aviso dice que un cargo cobró y la consulta todavía no trae ninguno así: no se sabe si es el segundo. */
export function cargoSinReflejar(aviso: AvisoNormalizado, confirmado: EstadoCobro): boolean {
  if (aviso.cargoCobrado === undefined || cargosCobrados(aviso, confirmado).length > 1) return false;
  const cobrados = confirmado.cargosCobrados ?? [];
  return cobrados.length === 0;
}

/**
 * Dos cargos cobrados en el mismo cobro: el pago cubre su venta y se entrega como siempre (una vez), y el dinero de más va a «Por
 * revisar». Una vez por cargo: si todos ya se habían avisado en este pago (aunque Gerencia ya lo haya revisado), nada; uno nuevo se
 * vuelve a avisar. No se anota como otro pago: la pasarela lo tiene en la misma referencia, y se devuelve desde su panel. Lo que no
 * cuadró por otra cosa ya va a «Por revisar» con su nota. Con el pago bloqueado.
 */
async function conVariosCargos(tx: Tx, { aviso, confirmado }: Entrada, r: ResultadoAviso): Promise<ResultadoAviso> {
  const cargos = cargosCobrados(aviso, confirmado);
  if (r.result === 'no_cuadra' || !r.paymentId || cargos.length < 2) return r;
  const antes = await tx
    .select({ note: gatewayEvent.note })
    .from(gatewayEvent)
    .where(and(eq(gatewayEvent.paymentId, r.paymentId), like(gatewayEvent.note, `${NOTA_VARIOS_CARGOS}%`)));
  const yaAvisados = new Set(antes.flatMap((g) => cargosDeLaNota(g.note)));
  if (cargos.every((id) => yaAvisados.has(id))) return r;
  const note = notaDeVariosCargos(cargos);
  return r.result === 'aplicado' ? { ...r, note, aRevisar: true } : noCuadra(note, { paymentId: r.paymentId });
}

/** El aviso de un cargo que cobró (`cargoCobrado`): no toca el pago ni la venta; solo mira si es el segundo de su cobro. */
async function cargoCobradoTx(tx: Tx, input: Entrada): Promise<ResultadoAviso> {
  const { proveedor, aviso, confirmado } = input;
  const visto = await buscarPago(tx, proveedor, aviso.referencia, aviso.pagoId);
  if (!visto) return ignorado(NOTAS_AVISO.sinDinero);
  // Pasada la espera (aviso.ts) y la consulta sigue sin reflejarlo: se contradicen, y no se calla.
  if (confirmado && cargoSinReflejar(aviso, confirmado)) return noCuadra(NOTAS_AVISO.noConfirma, { paymentId: visto.id });
  if (cargosCobrados(aviso, confirmado).length < 2) return ignorado(NOTAS_AVISO.sinDinero);
  // Los mismos candados que el aviso del cobro (spec 3 §9): a la vez, solo uno lo manda a «Por revisar».
  await bloquearVentas(tx, [visto.saleId]);
  await bloquearPagos(tx, [visto.id]);
  return conVariosCargos(tx, input, ignorado(NOTAS_AVISO.sinDinero, { paymentId: visto.id }));
}

/** El reembolso del aviso, de esa pasarela, por su referencia y por nuestro id. Como `buscarPago`. Lo usa también E3. */
export async function buscarReembolso(tx: Tx, proveedor: Provider, referencia: string | null, reembolsoId: string | null): Promise<RefundRow | null> {
  const [porRef] = referencia ? await tx.select().from(refund).where(and(eq(refund.provider, proveedor), eq(refund.providerRef, referencia))) : [];
  const [porId] = reembolsoId && isUuid(reembolsoId) ? await tx.select().from(refund).where(and(eq(refund.id, reembolsoId.toLowerCase()), eq(refund.provider, proveedor))) : [];
  if (porRef && porId && porRef.id !== porId.id) return null;
  return porRef ?? porId ?? null;
}

/**
 * Bloquea un reembolso en el orden de la §9: su venta, el pago que devuelve y luego él. El pago, aunque aquí ninguna flecha
 * sube lo devuelto: así quien devuelve contra ese pago (3d) y el aviso nunca deciden a la vez sobre el mismo dinero.
 */
async function bloquearReembolso(tx: Tx, refundId: string): Promise<RefundRow> {
  const [visto] = await tx.select({ saleId: refund.saleId, paymentId: refund.paymentId }).from(refund).where(eq(refund.id, refundId));
  if (!visto) throw new Error(`No existe el reembolso ${refundId}.`);
  await bloquearVentas(tx, [visto.saleId]);
  if (visto.paymentId) await bloquearPagos(tx, [visto.paymentId]);
  return (await bloquearReembolsos(tx, [refundId])).get(refundId.toLowerCase())!;
}

async function quienDeLaVenta(tx: Tx, saleId: string): Promise<string> {
  const [v] = await tx.select({ studentId: sale.studentId, buyerName: sale.buyerName }).from(sale).where(eq(sale.id, saleId));
  return v ? quienDe(tx, v) : 'quien compró';
}

/**
 * La pasarela hizo el reembolso (aviso `reembolso.hecho`, o lo que respondió al reloj, E5): `pendiente` → `hecho`, con su
 * referencia y su comprobante «D-» (spec §7 y §10). Uno ya `hecho` se ignora; uno `fallido` no lo esperaba.
 */
export async function reembolsoHechoTx(tx: Tx, input: { refundId: string; referencia: string | null }, now: Date): Promise<ResultadoAviso> {
  const r = await bloquearReembolso(tx, input.refundId);
  const ids = { refundId: r.id };
  if (r.status === 'hecho') return ignorado(NOTAS_AVISO.yaAplicado, ids);
  if (r.status === 'fallido') return noCuadra(NOTAS_AVISO.noEspera, ids);
  if (input.referencia && r.providerRef && input.referencia !== r.providerRef) return noCuadra(NOTAS_AVISO.otraReferencia, ids);
  await tx
    .update(refund)
    .set({ status: 'hecho', doneAt: now, ...(r.providerRef || !input.referencia ? {} : { providerRef: input.referencia }) })
    .where(eq(refund.id, r.id));
  const d = await emitirReciboDevolucionTx(tx, r.id, now);
  await logAudit(tx, {
    actorId: null,
    action: 'venta.reembolso_hecho',
    entity: 'venta',
    entityId: r.saleId,
    summary: `La pasarela devolvió ${formatMXN(r.amountCents)} a ${await quienDeLaVenta(tx, r.saleId)} (${d.folio})`,
  });
  return { result: 'aplicado', ...ids };
}

/**
 * La pasarela no pudo hacer el reembolso, o lo regresó (spec §7, `reembolso.revertido`, y un `reembolso.fallido` que
 * llega a uno ya `hecho`): → `fallido` con su código; si estaba `hecho`, su «D-» queda `cancelado`. Va a «Por revisar»,
 * donde se decide si se devuelve otra vez. Un `revertido` sobre uno que no estaba `hecho` no lo esperaba.
 */
export async function reembolsoFallidoTx(
  tx: Tx,
  input: { refundId: string; codigoFallo: string | null; revertido?: boolean; referencia?: string | null },
): Promise<ResultadoAviso> {
  const r = await bloquearReembolso(tx, input.refundId);
  const ids = { refundId: r.id };
  if (r.status === 'fallido') return ignorado(NOTAS_AVISO.yaAplicado, ids);
  if (input.revertido && r.status !== 'hecho') return noCuadra(NOTAS_AVISO.noEspera, ids);
  // Otra referencia que la anotada es otro reembolso: sobre uno `hecho` haría subir el disponible con dinero ya devuelto.
  if (input.referencia && r.providerRef && input.referencia !== r.providerRef) return noCuadra(NOTAS_AVISO.otraReferencia, ids);
  // El motivo se anota una vez (refund_inmutable): si ya traía uno, se queda.
  await tx.update(refund).set({ status: 'fallido', failureCode: r.failureCode ?? input.codigoFallo }).where(eq(refund.id, r.id));
  const quien = await quienDeLaVenta(tx, r.saleId);
  let summary = `La pasarela no pudo devolver ${formatMXN(r.amountCents)} a ${quien}`;
  if (r.status === 'hecho') {
    const d = await reciboVigente(tx, { refundId: r.id });
    if (d) await cancelarReciboTx(tx, d.receiptId);
    summary = `La devolución de ${formatMXN(r.amountCents)} a ${quien}${d ? ` (${d.folio})` : ''} se revirtió: el dinero volvió al estudio`;
  }
  await aRevisarTx(tx, { kind: 'reembolso_fallido', refundId: r.id, saleId: r.saleId });
  await logAudit(tx, { actorId: null, action: 'venta.reembolso_fallido', entity: 'venta', entityId: r.saleId, summary });
  return { result: 'aplicado', ...ids };
}

/** `reembolso.hecho`, `reembolso.fallido` y `reembolso.revertido` (spec §7): buscan su reembolso y revisan el monto. */
async function reembolsoDeAvisoTx(tx: Tx, { proveedor, aviso }: Entrada, now: Date): Promise<ResultadoAviso> {
  const visto = await buscarReembolso(tx, proveedor, aviso.referencia, aviso.reembolsoId);
  if (!visto) return noCuadra(NOTAS_AVISO.sinReembolso);
  if (aviso.montoCents !== null && aviso.montoCents !== visto.amountCents) return noCuadra(NOTAS_AVISO.monto, { refundId: visto.id });
  if (aviso.tipo === 'reembolso.hecho') return reembolsoHechoTx(tx, { refundId: visto.id, referencia: aviso.referencia }, now);
  return reembolsoFallidoTx(tx, { refundId: visto.id, codigoFallo: aviso.codigoFallo, revertido: aviso.tipo === 'reembolso.revertido', referencia: aviso.referencia });
}

/**
 * Aplica un aviso ya leído (y, si mete dinero, ya confirmado: `confirmado`) en la transacción de E3. No toca
 * `gateway_event` ni manda el `no_cuadra` a «Por revisar»: eso lo hace E3, que tiene el id del aviso.
 */
export async function aplicarAvisoTx(tx: Tx, input: Entrada, now: Date): Promise<ResultadoAviso> {
  switch (input.aviso.tipo) {
    case 'cobro.pagado':
      return conVariosCargos(tx, input, await cobroPagadoTx(tx, input, now, false));
    case 'spei.recibido':
      return conVariosCargos(tx, input, await cobroPagadoTx(tx, input, now, true));
    case 'cobro.rechazado':
    case 'cobro.fallido':
    case 'cobro.vencido':
      return cobroSinPagarTx(tx, input, now);
    case 'cobro.en_proceso':
      return cobroEnProcesoTx(tx, input);
    case 'reembolso.hecho':
    case 'reembolso.fallido':
    case 'reembolso.revertido':
      return reembolsoDeAvisoTx(tx, input, now);
    case 'reembolso.externo':
    case 'contracargo':
      return soloPorRevisarTx(tx, input);
    case 'otro':
      if (input.aviso.cargoCobrado !== undefined) return cargoCobradoTx(tx, input);
      return input.aviso.mueveDinero ? noCuadra(NOTAS_AVISO.desconocido) : ignorado(NOTAS_AVISO.sinDinero);
  }
}
