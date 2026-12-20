import type { GatewayState, HoldCloseReason, HoldStatus, MotivoRechazo, PaymentStatus, SaleStatus } from '@/db/schema';

/*
 * El estado de una compra en línea para su pantalla (spec 3b §4). Puro: quien llama (`compraParaAlumna`, K1) junta la
 * venta, su último pago, su último lugar, los rechazos de la última hora y tres cosas que sabe él (si vuelve de pagar, si su
 * clase todavía tiene lugar, si tiene una oferta viva en ella). Devuelve claves, nunca textos: los textos son del dibujo
 * (huecos H2 y H3).
 */

export const ESTADOS_COMPRA = [
  'pagada_sin_entregar', 'pagada_con_reserva', 'pagada_perdio_lugar', 'pagada_clase_pendiente', 'pagada_sin_clase',
  'confirmando', 'cerrada', 'anulada', 'muchos_intentos', 'sin_abrir', 'no_paso', 'por_pagar_con_lugar', 'por_pagar_sin_lugar',
] as const;
export type EstadoCompra = (typeof ESTADOS_COMPRA)[number];
/** Spec 3b §11.7: al quinto rechazo de la última hora, «Muchos intentos». */
export const TOPE_RECHAZOS_HORA = 5;
/** Spec 3b §11.7: compras en línea que una alumna puede empezar en una hora. */
export const TOPE_COMPRAS_HORA = 20;
/**
 * «La última hora» de los dos topes (spec 3b §11.7): cuenta lo de `created_at > now − VENTANA_TOPES_MS` (estricto: lo de
 * hace justo una hora ya no cuenta). Lo usan `rechazosUltimaHora` y `comprasUltimaHora` (K1) y el quinto rechazo de
 * `cobroSinPagarTx` (N1): el mismo corte en los tres, para que la pantalla y la entrega cuenten igual.
 */
export const VENTANA_TOPES_MS = 3_600_000;
/**
 * Pantalla: «Está tardando» a los 2 minutos de «Confirmando» (spec 3b §4). No es `LISTA_TARDE_MS` (N1, el aviso de una
 * compra confirmada tarde), aunque hoy valgan lo mismo: si una cambia, la otra no.
 */
export const AVISO_TARDA_MS = 120_000;

export type EntradaEstado = {
  venta: { status: SaleStatus; classId: string | null; paidAt: Date | null };
  /** El último pago de la venta. */
  pago: { status: PaymentStatus; providerRef: string | null; gatewayState: GatewayState | null; failureCode: MotivoRechazo | null } | null;
  /** El último lugar de esta venta. */
  lugar: { status: HoldStatus; closeReason: HoldCloseReason | null; expiresAt: Date } | null;
  deliveryIssue: string | null;
  rechazosUltimaHora: number;
  vuelveDePagar: boolean;
  claseConLugar: boolean;
  ofertaViva: boolean;
  /** Una reserva en pie de la alumna en `venta.classId` (la calcula K1); false sin clase. */
  tieneReserva: boolean;
};

export type VistaCompra = {
  estado: EstadoCompra;
  /** Solo en 'no_paso'. */
  motivoRechazo: MotivoRechazo | null;
  /**
   * En 'por_pagar_sin_lugar' y 'no_paso', si tuvo lugar y lo perdió (sin 'otra_compra': lo cambió ella). En
   * 'pagada_clase_pendiente', solo si lo soltó el estudio (cancelar, mover, reformer fuera; caso 20).
   */
  porQuePerdio: HoldCloseReason | null;
  /** Solo con lugar apartado. */
  lugarHasta: Date | null;
  /** El tiempo en cero con el pago sin resolver: «Revisando tu lugar…» en vez del tiempo. */
  revisandoLugar: boolean;
  /** En 'pagada_clase_pendiente'. */
  claseDespues: 'reservar' | 'tomar_mi_lugar' | 'elegir_otra' | null;
};

const VACIA: Omit<VistaCompra, 'estado'> = { motivoRechazo: null, porQuePerdio: null, lugarHasta: null, revisandoLugar: false, claseDespues: null };

type Lugar = NonNullable<EntradaEstado['lugar']>;

/** Pagó a tiempo y la reserva no se pudo: su lugar se cerró por tiempo y el cobro es de antes o del mismo instante. */
const perdioATiempo = (lugar: Lugar, paidAt: Date | null) =>
  (lugar.status === 'vencido' || lugar.status === 'soltado') && lugar.closeReason === 'tiempo' && paidAt !== null && paidAt.getTime() <= lugar.expiresAt.getTime();

/** Por qué perdió el lugar (spec 3b §4): sale de `close_reason`, salvo si ella lo pasó a otra compra. */
const porQuePerdio = (lugar: Lugar | null): HoldCloseReason | null =>
  lugar && (lugar.status === 'vencido' || lugar.status === 'soltado') && lugar.closeReason && lugar.closeReason !== 'otra_compra' ? lugar.closeReason : null;

/** Ya pagada: solo se dice por qué perdió el lugar si fue cosa del estudio (caso 20: «la canceló el estudio»). */
const CIERRES_DEL_ESTUDIO: readonly HoldCloseReason[] = ['clase_cancelada', 'clase_movida', 'reformer_fuera'];
const porQuePerdioPagada = (lugar: Lugar | null): HoldCloseReason | null => {
  const r = porQuePerdio(lugar);
  return r && CIERRES_DEL_ESTUDIO.includes(r) ? r : null;
};

/** Lo del lugar mientras sigue apartado: hasta cuándo, y si ya llegó a cero sin que el pago se resuelva. */
const delLugar = (lugar: Lugar | null, now: Date): Pick<VistaCompra, 'lugarHasta' | 'revisandoLugar'> =>
  lugar?.status === 'apartado' ? { lugarHasta: lugar.expiresAt, revisandoLugar: now.getTime() >= lugar.expiresAt.getTime() } : { lugarHasta: null, revisandoLugar: false };

/** La tabla de la spec 3b §4, en su orden: gana el primero que se cumple. */
export function estadoDeCompra(e: EntradaEstado, now: Date): VistaCompra {
  const vista = (estado: EstadoCompra, extra: Partial<VistaCompra> = {}): VistaCompra => ({ ...VACIA, estado, ...extra });
  const { venta, pago, lugar } = e;

  if (venta.status === 'anulada') return vista('anulada');
  if (venta.status === 'pagada') {
    if (e.deliveryIssue) return vista('pagada_sin_entregar');
    // Con el lugar `vencido` y el pago a tiempo, `reservarAlPagarTx` sí reserva y el lugar se queda `vencido` (el CHECK de
    // `usado` pide el cierre vacío): la reserva en pie de esa clase dice más que el lugar (revisión, hallazgo 6).
    if (lugar?.status === 'usado' || (venta.classId !== null && e.tieneReserva)) return vista('pagada_con_reserva');
    if (venta.classId) {
      if (lugar && perdioATiempo(lugar, venta.paidAt)) return vista('pagada_perdio_lugar');
      return vista('pagada_clase_pendiente', {
        claseDespues: e.ofertaViva ? 'tomar_mi_lugar' : e.claseConLugar ? 'reservar' : 'elegir_otra',
        porQuePerdio: porQuePerdioPagada(lugar),
      });
    }
    return vista('pagada_sin_clase');
  }

  const cerrada = venta.status === 'vencida' || venta.status === 'cancelada';
  const sinRespuesta = pago !== null && pago.status === 'pendiente' && pago.providerRef !== null && (pago.gatewayState === null || pago.gatewayState === 'sin_respuesta');
  // Abierta con la pasarela sin responder: «Confirmando» si vuelve de pagar o si la última consulta quedó `sin_respuesta`
  // (la misma que lleva a K2 a responder `confirmando` en vez de cancelarla; pregunta 7, resuelta el 2026-12-19).
  const abiertaSinRespuesta = venta.status === 'abierta' && sinRespuesta && (e.vuelveDePagar || pago?.gatewayState === 'sin_respuesta');
  if (pago?.gatewayState === 'en_proceso' || abiertaSinRespuesta || (cerrada && pago?.gatewayState === 'sin_respuesta')) {
    return vista('confirmando');
  }
  if (cerrada) return vista('cerrada');

  // Abierta.
  if (e.rechazosUltimaHora >= TOPE_RECHAZOS_HORA) return vista('muchos_intentos');
  if (!pago || (pago.status === 'pendiente' && pago.providerRef === null)) return vista('sin_abrir');
  if (pago.gatewayState === 'rechazado') {
    return vista('no_paso', { motivoRechazo: pago.failureCode ?? 'tecnico', porQuePerdio: porQuePerdio(lugar), ...delLugar(lugar, now) });
  }
  if (lugar?.status === 'apartado') return vista('por_pagar_con_lugar', delLugar(lugar, now));
  return vista('por_pagar_sin_lugar', { porQuePerdio: porQuePerdio(lugar) });
}
