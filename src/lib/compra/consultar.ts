import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { payment, type GatewayState, type MotivoRechazo } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { bloquearPagos, bloquearVentas } from '@/lib/dinero/candados';
import { aplicarConsulta } from '@/lib/pagos/aviso';
import { cancelarCobroDe } from '@/lib/pagos/cobrar';
import { conTope, conductorDe } from '@/lib/pagos/conductores';
import type { Conductor, EstadoCobro } from '@/lib/pagos/tipos';

/*
 * Preguntar a la pasarela por un pago, fuera de toda transacción (spec 3 §2, regla 8), y anotar lo que dijo:
 * - pagado: se aplica por el camino de un aviso (`aplicarConsulta`, id `consulta:<pago>`): un paquete, un folio, un recibo
 *   aunque llegue a la vez que el aviso (caso 5);
 * - lo demás: `gateway_state` y `checked_at` en una transacción corta (venta, luego pago: spec 3 §9), y el motivo si se
 *   rechazó, con la tabla de «Nombres compartidos» › K2 (`anotacion`). `estadoDeCompra` lee de ahí («Confirmando» con
 *   `en_proceso` o `sin_respuesta`). La usan K2, K3 y los pasos `lugares`, `seguimiento` y `vencer` del reloj (N2): una
 *   sola forma de anotar una consulta (revisión, hallazgo 12).
 * No cierra el pago ni el lugar: eso es de su aviso, del reloj (N2) y de `revisarCompra` (K3).
 * Un pago `vencido` no se consulta con `consultarPago` sino con `consultarVencido` (abajo): la consulta le borra la marca
 * de «sin confirmar» y, si su cobro sigue vivo, alguien tiene que cancelarlo (revisión de K2, segunda vuelta, decisión 15).
 */

/**
 * `vivo` en «no pagado»: el cobro sigue abierto allá (`EstadoCobro.estado === 'pendiente'`, con o sin motivo de rechazo) y
 * se podría pagar todavía; sin `vivo`, ya murió (`fallido`, `vencido` o `no_existe`) y no hay nada que cancelar.
 */
export type ConsultaPago =
  | { tipo: 'pagado'; aplicado: boolean }
  | { tipo: 'en_proceso' }
  | { tipo: 'sin_respuesta' }
  | { tipo: 'no_pagado'; rechazo: MotivoRechazo | null; vivo: boolean };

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
    .select({ id: payment.id, saleId: payment.saleId, status: payment.status, provider: payment.provider, providerRef: payment.providerRef })
    .from(payment)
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
      return { tipo: 'pagado', aplicado: r.status === 200 };
    }
  }
  const { gatewayState, rechazo } = anotacion(estado);
  const visto = await inBookingTx(db, async (tx) => {
    await bloquearVentas(tx, [pago.saleId]);
    const fila = (await bloquearPagos(tx, [pago.id])).get(pago.id);
    // Un aviso pudo pagarlo mientras se preguntaba: uno pagado ya no cambia (G1, `payment_inmutable`) y se dice pagado.
    if (fila?.status === 'pagado') return 'pagado' as const;
    if (!fila || (fila.status !== 'pendiente' && fila.status !== 'vencido')) return 'otro' as const;
    // Pregunta 7: sin referencia, la pasarela pudo encontrar la orden por nuestro id; se anota solo si sigue sin una.
    const hallada = fila.providerRef === null && estado?.referencia ? { providerRef: estado.referencia } : {};
    await tx
      .update(payment)
      .set({ gatewayState, checkedAt: now, ...hallada, ...(rechazo && fila.status === 'pendiente' ? { failureCode: rechazo } : {}) })
      .where(eq(payment.id, pago.id));
    return 'anotado' as const;
  });
  if (visto === 'pagado') return { tipo: 'pagado', aplicado: true };
  if (visto === 'otro') return null;
  if (gatewayState === 'en_proceso') return { tipo: 'en_proceso' };
  if (gatewayState === 'sin_respuesta') return { tipo: 'sin_respuesta' };
  return { tipo: 'no_pagado', rechazo, vivo: estado?.estado === 'pendiente' };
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
 * pasarela no confirmó: si `cancelarCobroDe` da false, ella ya lo volvió a marcar. null: el pago no está `vencido` o no es
 * de pasarela (no pregunta).
 * El hueco que queda, que el proceso muera entre la consulta y la cancelación (la marca ya se borró), no se cubre aquí: la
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
  return (await cancelarCobroDe(db, pagoId, { conductor: opts.conductor })) ? { tipo: 'cancelado' } : { tipo: 'sin_confirmar' };
}
