import { and, eq } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { gatewayEvent, payment, sale, type GatewayState, type MotivoRechazo, type Provider } from '@/db/schema';
import { inBookingTx, lockStudentRow } from '@/lib/booking/core';
import { bloquearPagos, bloquearVentas } from '@/lib/dinero/candados';
import { INTENTO_SIN_NOMBRE_DE_CONSULTA, anotarRechazosTx, quedaEnProcesoTx, vencerPendientesAlTopeTx, type RechazoVisto } from '@/lib/pagos/aplicar';
import { aplicarConsulta } from '@/lib/pagos/aviso';
import { cancelarCobroDe, cancelarVencido, type VencidoPorCancelar } from '@/lib/pagos/cobrar';
import { conTope, conductorDe } from '@/lib/pagos/conductores';
import { correoNoAceptado, sinMarcaDeCorreo } from '@/lib/pagos/correo-marca';
import type { Conductor, EstadoCobro } from '@/lib/pagos/tipos';

/*
 * Preguntar a la pasarela por un pago, fuera de toda transacción (spec 3 §2, regla 8), y anotar lo que dijo:
 * - pagado: se aplica por el camino de un aviso (`aplicarConsulta`, id `consulta:<pago>`): un paquete, un folio, un recibo
 *   aunque llegue a la vez que el aviso (caso 5); si no se pudo aplicar, uno `pendiente` queda `en_proceso` y uno `vencido`,
 *   si su consulta ya se procesó, solo con su `checked_at` (decisión 19; `anotarPagadoSinAplicar`);
 * - lo demás: `gateway_state` y `checked_at` en una transacción corta (venta, luego pago: spec 3 §9), y el motivo si se
 *   rechazó, con la tabla de «Nombres compartidos» › K2 (`anotacion`). `estadoDeCompra` lee de ahí («Confirmando» con
 *   `en_proceso` o `sin_respuesta`). La usan K2, K3 y los pasos `lugares` y `vencer` del reloj (N2) con los pendientes, y
 *   `consultarVencido` (abajo; K2, K3 y `seguimiento` de N2) con los vencidos: una sola forma de anotar una consulta
 *   (revisión, hallazgo 12).
 * Excepción (revisión de K2, tercera vuelta, decisión 16): bajo candado, un pago `vencido` cuyo cobro sigue vivo allá
 * (`pendiente`, con o sin motivo) no cambia su `gateway_state` ni su `failure_code`, solo `checked_at` (y la referencia
 * hallada): su marca de «sin confirmar» la quita solo `consultarVencido`, tras una cancelación confirmada. Cubre al que se
 * leyó `pendiente` y venció mientras se preguntaba (el reloj, o «Intentar otra vez», lo vencen y su cancelación no se
 * confirma). Sin referencia con qué cancelarlo, queda `sin_respuesta`.
 * No cierra el pago ni el lugar: eso es de su aviso, del reloj (N2) y de `revisarCompra` (K3). Salvo el tope (caso 43, F1,
 * Fable 1): un rechazo que ve la consulta cuenta como el de su aviso (`anotarRechazoTx`, una sola vez con su intento,
 * llegue primero uno u otro), y si es el quinto de la hora el pago vence aquí y su cobro se cancela después de la
 * transacción, lo mismo que con el aviso. El `fallido` cuenta con el pago `pendiente` y, sobre uno `vencido`, solo con su
 * intento, como `cobro.fallido` (F1, segunda vuelta, hallazgo 2). Con la lista entera de cargos rechazados
 * (`estado.rechazos`, hallazgo 3) se anota uno por cada uno; sin ella, solo el último (no se sabe si hubo otros).
 * Un pago que ya se leyó `vencido` no se consulta con `consultarPago` sino con `consultarVencido`: si su cobro sigue vivo,
 * alguien tiene que cancelarlo (revisión de K2, segunda vuelta, decisión 15).
 */

/**
 * `vivo` en «no pagado»: el cobro sigue abierto allá (`EstadoCobro.estado === 'pendiente'`, con o sin motivo de rechazo) y
 * se podría pagar todavía; sin `vivo`, ya murió (`fallido`, `vencido` o `no_existe`) y no hay nada que cancelar.
 */
export type ConsultaPago = (
  | { tipo: 'pagado'; aplicado: boolean }
  | { tipo: 'en_proceso' }
  | { tipo: 'sin_respuesta' }
  | { tipo: 'no_pagado'; rechazo: MotivoRechazo | null; vivo: boolean }
) & {
  /**
   * La referencia que esta consulta anotó (pregunta 7: el pago no tenía y la pasarela halló la orden por nuestro id). Solo
   * cuando la anotó; `preguntarPorLaAnterior` la toma como la consultada (revisión de F1, menor 2).
   */
  referencia?: string;
};

/**
 * Lo que se anota de una respuesta que no es «pagado» (la tabla del contrato, K2). `null`: no contestó (error, tope, sin
 * conductor o `sinPreguntar`). `fallido` se anota como el aviso `cobro.fallido` de N1 (`rechazado`, con su motivo); un
 * `pendiente` con motivo es un intento que no pasó con el cobro vivo (también `rechazado`).
 */
export function anotacion(estado: EstadoCobro | null): { gatewayState: GatewayState; rechazo: MotivoRechazo | null } {
  if (!estado) return { gatewayState: 'sin_respuesta', rechazo: null };
  switch (estado.estado) {
    case 'en_proceso':
      return { gatewayState: 'en_proceso', rechazo: null };
    case 'fallido':
      return { gatewayState: 'rechazado', rechazo: estado.codigoFallo ?? 'tecnico' };
    case 'pendiente':
      return estado.codigoFallo ? { gatewayState: 'rechazado', rechazo: estado.codigoFallo } : { gatewayState: 'no_pagado', rechazo: null };
    default: // vencido, no_existe ('pagado' no llega aquí: lo aplica `aplicarConsulta`)
      return { gatewayState: 'no_pagado', rechazo: null };
  }
}

/**
 * Solo un pago de pasarela `pendiente` o `vencido` (uno vencido puede seguir en proceso, spec 3b §6.6); otro: null, sin
 * preguntar. `sinPreguntar` (el reloj, con la pasarela ya caída en esa vuelta): no llama y anota `sin_respuesta`, como la
 * tabla del contrato. Si bajo candado ya está `pagado` (un aviso llegó mientras se preguntaba), da pagado (revisión,
 * hallazgo 40).
 */
export async function consultarPago(
  db: Db,
  pagoId: string,
  now: Date,
  opts: { conductor?: Conductor; sinPreguntar?: boolean } = {},
): Promise<ConsultaPago | null> {
  const [pago] = await db
    .select({
      id: payment.id,
      saleId: payment.saleId,
      status: payment.status,
      provider: payment.provider,
      providerRef: payment.providerRef,
      gatewayState: payment.gatewayState,
      studentId: sale.studentId,
    })
    .from(payment)
    .innerJoin(sale, eq(sale.id, payment.saleId))
    .where(eq(payment.id, pagoId));
  if (!pago || !pago.provider || (pago.status !== 'pendiente' && pago.status !== 'vencido')) return null;
  let estado: EstadoCobro | null = null;
  if (!opts.sinPreguntar) {
    const conductor = opts.conductor ?? conductorDe(db, pago.provider);
    if (conductor) {
      try {
        estado = await conTope(conductor.consultarCobro({ referencia: pago.providerRef ?? undefined, pagoId: pago.id }));
      } catch (e) {
        console.error(`[compra] la pasarela no contestó por el pago ${pago.id}`, e);
      }
    }
    if (estado?.estado === 'pagado' && conductor) {
      const r = await aplicarConsulta(db, { conductor, pagoId: pago.id, estado }, now);
      try {
        await anotarPagadoSinAplicar(db, conductor.proveedor, pago.saleId, pago.id, estado.referencia, now);
      } catch (e) {
        // Si falla, igual se dice lo que dijo la pasarela; la siguiente consulta lo vuelve a intentar.
        console.error(`[compra] no se pudo anotar la consulta del pago ${pago.id}`, e);
      }
      // «Aplicado» solo si el pago quedó pagado (F1, Fable 4): un 200 también es la consulta que no cuadró o se ignoró, y
      // ese dinero está en «Por revisar», no en la compra.
      const [ahora] = await db.select({ status: payment.status }).from(payment).where(eq(payment.id, pago.id));
      return { tipo: 'pagado', aplicado: r.status === 200 && ahora?.status === 'pagado' };
    }
  }
  const { gatewayState, rechazo } = anotacion(estado);
  // Un rechazo que contar (caso 43): el intento que no pasó con el cobro vivo (como `cobro.rechazado`) o el cobro que murió
  // con su motivo (como `cobro.fallido`). Sin alumna no hay a quién contárselo.
  const deRechazo = estado?.estado === 'pendiente' && estado.codigoFallo ? ('rechazado' as const) : estado?.estado === 'fallido' ? ('fallido' as const) : null;
  // El pendiente vivo de la venta que vence aquí si el quinto cae sobre un pago ya vencido (hallazgo de Fable, F1).
  let otrosAlTope: VencidoPorCancelar[] = [];
  let anotada = null as string | null;
  const visto = await inBookingTx(db, async (tx) => {
    otrosAlTope = [];
    anotada = null;
    // Alumna antes que la venta (spec 3 §9), como el aviso: dos rechazos a la vez no se cuentan a medias.
    if (deRechazo && pago.studentId) await lockStudentRow(tx, pago.studentId);
    await bloquearVentas(tx, [pago.saleId]);
    const fila = (await bloquearPagos(tx, [pago.id])).get(pago.id);
    // Un aviso pudo pagarlo mientras se preguntaba: uno pagado ya no cambia (G1, `payment_inmutable`) y se dice pagado.
    if (fila?.status === 'pagado') return 'pagado' as const;
    if (!fila || (fila.status !== 'pendiente' && fila.status !== 'vencido')) return 'otro' as const;
    // Pregunta 7: sin referencia, la pasarela pudo encontrar la orden por nuestro id; se anota solo si sigue sin una.
    const hallada = fila.providerRef === null && estado?.referencia ? { providerRef: estado.referencia } : {};
    anotada = hallada.providerRef ?? null;
    // La marca del correo (Parte zk) se queda si la pasarela no contesta o no tiene la orden; con la orden hallada, se va.
    const sinMarca = estado && estado.estado !== 'no_existe' ? sinMarcaDeCorreo(fila) : {};
    // Sobre un `vencido`, el `fallido` sin ningún intento con nombre no cuenta: puede ser la cancelación que pedimos
    // nosotros, no un rechazo (hallazgo 2). Con su intento (o la lista), sí: la llave quita el que ya contó su aviso.
    const sinNombre = !estado?.intento && !estado?.rechazos?.length;
    const cuentan =
      deRechazo && pago.studentId && rechazo && estado && (deRechazo === 'rechazado' || fila.status === 'pendiente' || !sinNombre)
        ? rechazosDeConsulta(estado, rechazo, pago.id, pago.studentId)
        : [];
    const alTope = cuentan.length ? await anotarRechazosTx(tx, cuentan, now) : false;
    // El quinto sobre un pago que ya no está pendiente (la pieza vieja de uno que venció «Intentar otra vez»): se cierra a
    // la quinta igual (spec 3b §11.7, caso 43), con el pendiente vivo de la venta, como con su aviso. Su cobro se cancela
    // después de la transacción.
    if (alTope && fila.status !== 'pendiente') otrosAlTope = await vencerPendientesAlTopeTx(tx, pago.saleId, now);
    if (alTope && deRechazo === 'rechazado' && fila.status === 'pendiente') {
      // El quinto rechazo de la hora (spec 3b §11.7): vence aquí, como con su aviso, y su cobro (vivo) se cancela después de
      // la transacción. Queda marcado `sin_respuesta` hasta que la pasarela confirme la cancelación (decisión 16).
      await tx
        .update(payment)
        .set({ status: 'vencido', closedAt: now, failureCode: rechazo, gatewayState: 'sin_respuesta', checkedAt: now, ...hallada })
        .where(eq(payment.id, pago.id));
      return 'al_tope' as const;
    }
    if (fila.status === 'vencido' && estado?.estado === 'pendiente') {
      // Un vencido cuyo cobro sigue vivo allá (decisión 16): su marca de «sin confirmar» no se toca, aunque se haya leído
      // `pendiente` y venciera mientras se preguntaba (el reloj o «Intentar otra vez» lo vencen y su `cancelarCobroDe` no
      // confirma). Solo `consultarVencido` la quita, después de una cancelación confirmada. Si no hay referencia con qué
      // cancelarlo (ni la tenía ni la halló), queda marcado `sin_respuesta` para que `seguimiento` lo siga.
      const sinConQueCancelar = fila.providerRef === null && !estado.referencia;
      await tx
        .update(payment)
        .set({ checkedAt: now, ...hallada, ...sinMarca, ...(sinConQueCancelar ? { gatewayState: 'sin_respuesta' as const } : {}) })
        .where(eq(payment.id, pago.id));
      return 'anotado' as const;
    }
    // Un `cobro.en_proceso` que llegó mientras se preguntaba (revisión de F1, menor 1): una respuesta que no es definitiva
    // (pendiente sin motivo, cobro muerto sin motivo, o sin respuesta) no lo pisa, y se dice en proceso; si no, `crearTx`
    // dejaría nacer otra compra encima. Solo el que cambió durante la pregunta: uno que ya estaba se pisa, o nunca se
    // limpiaría.
    const llegoEnProceso = fila.gatewayState === 'en_proceso' && pago.gatewayState !== 'en_proceso';
    // Una consulta anterior ya dijo que se cobró y no se pudo anotar: lo que conteste después (sin pagar, rechazado, vencido) la
    // contradice, y no está escrito que eso no pase. Con la compra abierta no suelta «Pagar»; al vencer, se sigue como siempre.
    const yaDijoPagado = fila.status === 'pendiente' && estado !== null && !!(await consultaPagada(tx, pago.provider!, pago.id));
    if (yaDijoPagado) {
      await tx.update(payment).set({ gatewayState: 'en_proceso', checkedAt: now, ...hallada, ...sinMarca }).where(eq(payment.id, pago.id));
      return 'en_proceso' as const;
    }
    if (llegoEnProceso && (gatewayState === 'no_pagado' || gatewayState === 'sin_respuesta')) {
      await tx.update(payment).set({ checkedAt: now, ...hallada, ...sinMarca }).where(eq(payment.id, pago.id));
      return 'en_proceso' as const;
    }
    // Un rechazo de verdad por sus datos, sin referencia, que la consulta no encuentra: sin su `rechazado`, el motivo se leería como la
    // marca del correo. Se va con él; sin referencia, ese motivo ya no se enseña (`sin_abrir`).
    const pareceMarca = !correoNoAceptado(fila) && correoNoAceptado({ ...fila, ...hallada, gatewayState });
    // Que no conteste no borra que estaba en proceso: con `sin_respuesta`, a quien escribe en otro aparato le quedaría la tarjeta
    // (R29). Uno vencido sí cambia: así `seguimiento` corta la vuelta.
    const sigueEnProceso = !estado && fila.status === 'pendiente' && fila.gatewayState === 'en_proceso';
    await tx
      .update(payment)
      .set({ gatewayState: sigueEnProceso ? 'en_proceso' : gatewayState, checkedAt: now, ...hallada, ...sinMarca, ...(pareceMarca ? { failureCode: null } : {}), ...(rechazo && fila.status === 'pendiente' ? { failureCode: rechazo } : {}) })
      .where(eq(payment.id, pago.id));
    return 'anotado' as const;
  });
  for (const v of otrosAlTope) {
    // Como el del quinto sobre el pendiente (abajo): de mejor esfuerzo, por `cancelarVencido`; sin confirmar, queda marcado.
    try {
      await cancelarVencido(db, v, { conductor: opts.conductor });
    } catch (e) {
      console.error(`[compra] no se pudo cancelar el cobro del pago ${v.id} al llegar al tope de rechazos`, e);
    }
  }
  if (visto === 'pagado') return { tipo: 'pagado', aplicado: true };
  if (visto === 'otro') return null;
  const conRef = anotada ? { referencia: anotada } : {};
  if (visto === 'en_proceso') return { tipo: 'en_proceso', ...conRef };
  if (visto === 'al_tope') {
    // Fuera de la transacción, de mejor esfuerzo, por el mismo camino que el quinto del aviso (`cancelarVencido`, K2):
    // confirmada, la marca vuelve a `rechazado`; sin confirmar, `cancelarCobroDe` ya la dejó para `seguimiento`.
    // `vivo: false`: ya no hay que cancelarlo otra vez.
    try {
      await cancelarVencido(db, { id: pago.id, antes: 'rechazado' }, { conductor: opts.conductor });
    } catch (e) {
      console.error(`[compra] no se pudo cancelar el cobro del pago ${pago.id} al llegar al tope de rechazos`, e);
    }
    return { tipo: 'no_pagado', rechazo, vivo: false, ...conRef };
  }
  if (gatewayState === 'en_proceso') return { tipo: 'en_proceso', ...conRef };
  if (gatewayState === 'sin_respuesta') return { tipo: 'sin_respuesta', ...conRef };
  return { tipo: 'no_pagado', rechazo, vivo: estado?.estado === 'pendiente', ...conRef };
}

/**
 * Los rechazos que deja una consulta (caso 43): con la lista entera de cargos rechazados (`estado.rechazos`, F1, segunda
 * vuelta, hallazgo 3), uno por cada uno con su id (sin repetir llaves, y el último aunque la lista no lo traiga); sin ella,
 * solo el último, con su intento o, si no lo dice, `INTENTO_SIN_NOMBRE_DE_CONSULTA` (uno por pago). Sin la lista no se sabe
 * si hubo otros: un rechazo anterior sin aviso no se ve aquí (Q4a, con dos tarjetas rechazadas en la misma orden).
 */
function rechazosDeConsulta(estado: EstadoCobro, rechazo: MotivoRechazo, paymentId: string, studentId: string): RechazoVisto[] {
  const uno = (intento: string, failureCode: MotivoRechazo): RechazoVisto => ({ paymentId, studentId, failureCode, intento, gatewayEventId: null });
  const lista = estado.rechazos ?? [];
  if (lista.length === 0) return [uno(estado.intento ?? INTENTO_SIN_NOMBRE_DE_CONSULTA, rechazo)];
  const out = new Map<string, RechazoVisto>();
  for (const r of lista) if (!out.has(r.intento)) out.set(r.intento, uno(r.intento, r.codigoFallo));
  if (estado.intento && !out.has(estado.intento)) out.set(estado.intento, uno(estado.intento, rechazo));
  return [...out.values()];
}

/**
 * La pasarela dijo pagado y el pago no quedó `pagado`: la base o el programa fallaron, no cuadró, se ignoró o Gerencia ya lo
 * cerró («Ya lo revisé»). Uno ya `pagado` no se toca (G1, `payment_inmutable`).
 * - `pendiente`: queda `en_proceso` (`quedaEnProcesoTx`), para que «Pagar» no vuelva sobre una orden ya cobrada.
 * - `vencido` (decisión 19, K2): solo `checked_at`, para que `seguimiento` lo siga a su paso de 10 minutos y no cada minuto, y
 *   solo si su consulta `consulta:<pago>` ya se procesó. Ni `gateway_state` ni la marca: la de un vencido solo la quita una
 *   cancelación confirmada (decisión 16), y dejarlo sin consultar perdería un cambio allá. Sin procesar (500, o en `error`), la
 *   hora no avanza: la vuelve a aplicar el paso `avisos` y `seguimiento` se la salta (revisión de N2).
 * La fila del aviso se lee con el pago ya bloqueado.
 */
async function anotarPagadoSinAplicar(db: Db, proveedor: Provider, saleId: string, pagoId: string, referencia: string | null, now: Date): Promise<void> {
  await inBookingTx(db, async (tx) => {
    const fila = await quedaEnProcesoTx(tx, { saleId, paymentId: pagoId, referencia, checkedAt: now });
    if (fila?.status !== 'vencido') return;
    if (!(await consultaPagada(tx, proveedor, pagoId))?.processedAt) return;
    await tx.update(payment).set({ checkedAt: now }).where(eq(payment.id, pagoId));
  });
}

/** El aviso `consulta:<pago>`: solo existe si una consulta dijo que ese pago se cobró (`aplicarConsulta`). */
async function consultaPagada(tx: Tx, proveedor: Provider, pagoId: string): Promise<{ processedAt: Date | null } | undefined> {
  const [consulta] = await tx
    .select({ processedAt: gatewayEvent.processedAt })
    .from(gatewayEvent)
    .where(and(eq(gatewayEvent.provider, proveedor), eq(gatewayEvent.eventId, `consulta:${pagoId}`)));
  return consulta;
}

/**
 * Lo que quedó de un pago vencido: pagado (aplicado por el camino de un aviso); `cancelado`, la pasarela confirmó la
 * cancelación; `muerto`, su cobro ya no estaba vivo allá y no había nada que cancelar; `sin_confirmar`, no se sabe si se
 * cobró (la pasarela no contestó, está en proceso, o no confirmó la cancelación) y el pago queda marcado
 * (`gateway_state` `en_proceso` o `sin_respuesta`) para que `seguimiento` lo vuelva a consultar.
 */
export type ConsultaVencido = { tipo: 'pagado'; aplicado: boolean } | { tipo: 'cancelado' } | { tipo: 'muerto' } | { tipo: 'sin_confirmar' };

/**
 * La única forma de consultar un pago `vencido` (K2 en su paso 1, `revisarCompra` y `seguimiento` de N2; revisión de K2,
 * segunda vuelta, decisión 15). Lo consulta con `consultarPago` y, si su cobro sigue vivo allá, lo cancela con
 * `cancelarCobroDe`, las dos fuera de toda transacción. Uno que ya murió no se cancela: no hace falta y, con el simulado
 * (`cancelarCobro` da false con un cobro `fallido`), lo dejaría marcado para siempre. Nunca da por cancelado lo que la
 * pasarela no confirmó: la marca de un cobro vivo se quita solo después de un true de `cancelarCobroDe` (decisión 16); con
 * false, ella ya lo volvió a marcar, y si lanza, la marca sigue donde estaba. null: el pago no está `vencido` o no es de
 * pasarela (no pregunta).
 * Si el proceso muere entre la consulta y la cancelación, la marca sigue y `seguimiento` lo vuelve a consultar. Uno vivo
 * que no estaba marcado (lo puede consultar `revisarCompra`) queda sin seguimiento si muere ahí: lo cubre la pasarela, la
 * orden vence sola en su `expires_at` y un pago tardío llega por su aviso (spec 3 §7).
 */
export async function consultarVencido(
  db: Db,
  pagoId: string,
  now: Date,
  opts: { conductor?: Conductor; sinPreguntar?: boolean } = {},
): Promise<ConsultaVencido | null> {
  const [pago] = await db.select({ status: payment.status }).from(payment).where(eq(payment.id, pagoId));
  if (pago?.status !== 'vencido') return null;
  const c = await consultarPago(db, pagoId, now, opts);
  if (!c) return null;
  if (c.tipo === 'pagado') return c;
  if (c.tipo !== 'no_pagado') return { tipo: 'sin_confirmar' };
  if (!c.vivo) return { tipo: 'muerto' };
  // Con false, `cancelarCobroDe` ya lo volvió a marcar (o la marca nunca se fue: `consultarPago` no la toca en un vivo).
  if (!(await cancelarCobroDe(db, pagoId, { conductor: opts.conductor }))) return { tipo: 'sin_confirmar' };
  // Confirmada: ahora sí se quita la marca, con lo que se habría anotado de un pendiente (la tabla de K2, `anotacion`).
  // Un UPDATE de una sola fila, como `anotarSinConfirmar` de `cobrar.ts`: no cruza el orden venta → pago (spec 3 §9).
  await db
    .update(payment)
    .set({ gatewayState: c.rechazo ? 'rechazado' : 'no_pagado' })
    .where(and(eq(payment.id, pagoId), eq(payment.status, 'vencido')));
  return { tipo: 'cancelado' };
}
