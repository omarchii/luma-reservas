import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { payment, type GatewayState, type MotivoRechazo } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { bloquearPagos, bloquearVentas } from '@/lib/dinero/candados';
import { aplicarConsulta } from '@/lib/pagos/aviso';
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
 */

export type ConsultaPago =
  | { tipo: 'pagado'; aplicado: boolean }
  | { tipo: 'en_proceso' }
  | { tipo: 'sin_respuesta' }
  | { tipo: 'no_pagado'; rechazo: MotivoRechazo | null };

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
  return { tipo: 'no_pagado', rechazo };
}
