import type { GatewayState, HoldCloseReason, HoldStatus, MotivoRechazo, PaymentStatus, SaleStatus } from '@/db/schema';
import { correoNoAceptado } from '@/lib/pagos/correo-marca';

/*
 * El estado de una compra en línea para su pantalla (spec 3b §4). Puro: quien llama (`compraParaAlumna`, K1) junta la
 * venta, su último pago, su último lugar, los rechazos de la última hora y tres cosas que sabe él (si vuelve de pagar, si su
 * clase todavía tiene lugar, si tiene una oferta viva en ella). Devuelve claves, nunca textos: los textos son del dibujo
 * (huecos H2 y H3).
 */

export const ESTADOS_COMPRA = [
  'pagada_sin_entregar', 'pagada_con_reserva', 'pagada_perdio_lugar', 'pagada_clase_pendiente', 'pagada_sin_clase',
  'cobrada_de_mas', 'confirmando', 'cerrada', 'anulada', 'correo_no_aceptado', 'muchos_intentos', 'sin_abrir', 'no_paso', 'por_pagar_con_lugar', 'por_pagar_sin_lugar',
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
  /** El último lugar de esta venta; `closedAt` es cuándo dejó de estar apartado (null si sigue `apartado`). */
  lugar: { status: HoldStatus; closeReason: HoldCloseReason | null; expiresAt: Date; closedAt: Date | null; /** Su reformer sigue en uso (con `reformer_fuera`: se lo cedió a una reserva movida). */ enUso?: boolean } | null;
  deliveryIssue: string | null;
  rechazosUltimaHora: number;
  vuelveDePagar: boolean;
  /**
   * Tiene la pieza abierta en su pantalla y aún no toca «Pagar» (R29): que la pasarela no conteste no se la quita. Lo dice la
   * página y solo cambia lo que se enseña; con `vuelveDePagar`, en proceso o un pago anterior en el aire no pesa. Sin él, false.
   */
  escribiendo?: boolean;
  claseConLugar: boolean;
  ofertaViva: boolean;
  /** Una reserva en pie de la alumna en `venta.classId` (la calcula K1); false sin clase. */
  tieneReserva: boolean;
  /**
   * La clase ya no empieza a la hora que ella vio al apartar su último lugar (`payment_hold.class_starts_at`; la calcula
   * quien llama); false sin clase o sin lugar. Fable 2 de F1: con el lugar ya vencido, mover la clase no lo suelta.
   */
  claseMovida: boolean;
  /**
   * Algún pago de la venta, no solo el último, `vencido` y marcado `en_proceso` o `sin_respuesta` (`vencidoEnElAire` de
   * `reloj.ts`): puede entrar todavía. Da «Confirmando», como cuando el marcado es el último (spec 3b §6.6: «mientras, su
   * pantalla no dice que no se le cobró»; Fable 3, IMPORTANTE 2 de la revisión de F1), con la venta cerrada y también abierta
   * (R35: nunca «No se te cobró nada.» ni «Pagar» con un pago anterior sin respuesta). Lo calcula quien llama; sin él, solo
   * cuenta el último pago.
   */
  pagoEnElAire?: boolean;
  /**
   * La suma de los pagos de la venta `pagado` con `excess` (pago de más), en centavos; lo calcula quien llama, sin él 0. La
   * venta cancelada al empezar otra que ya se pagó, cuyo pago sí se cobró después (R15 del plan de las pantallas; la marca la
   * escribe `cobroPagadoTx`): con la venta cerrada da «Este pago sí se cobró» (`cobrada_de_mas`, DIBUJO-r), nunca
   * «Confirmando» ni «No se te cobró nada». Solo se lee lo que ya quedó `pagado`: no supone ningún cobro.
   */
  pagadoDeMasCents?: number;
  /** De eso, lo que ya se le devolvió (devoluciones `hecho` de esos pagos), en centavos; sin él 0. */
  devueltoDeMasCents?: number;
  /**
   * La otra compra, la que ya estaba pagada cuando entró el pago de más de esta, no se entregó (`otraSinEntregar` de
   * `otra-compra.ts`; arreglos de U4, DIBUJO-u): todavía no tiene su paquete y qué pasa con este pago lo decide Gerencia. Lo
   * calcula quien llama; sin él, false. Solo pesa en `cobrada_de_mas`.
   */
  otraSinEntregar?: boolean;
};

/**
 * Los motivos de perder el lugar que la pantalla enseña: los cuatro que traen texto en la spec 3b §4 y en el dibujo
 * aprobado. `reservo_aparte`, `venta_en_caja` y `otra_compra` no tienen texto: dan `null` (revisión aparte de G2).
 */
export const MOTIVOS_PERDIO_VISIBLES = ['tiempo', 'clase_cancelada', 'clase_movida', 'reformer_fuera'] as const satisfies readonly HoldCloseReason[];
/**
 * Y `clase_llena`: `reformer_fuera` con su reformer todavía en uso. No salió de uso: lo tomó la reserva de otra alumna que sí
 * perdió el suyo, y no quedó otro libre (R36; el «cedido» de `reformer-fuera.ts`).
 */
export type MotivoPerdioVisible = (typeof MOTIVOS_PERDIO_VISIBLES)[number] | 'clase_llena';

export type VistaCompra = {
  estado: EstadoCompra;
  /** Solo en 'no_paso'. */
  motivoRechazo: MotivoRechazo | null;
  /**
   * En 'por_pagar_sin_lugar', 'no_paso' y 'correo_no_aceptado', si tuvo lugar y lo perdió, solo con los cuatro de `MOTIVOS_PERDIO_VISIBLES`. En
   * 'pagada_clase_pendiente', solo si lo soltó el estudio (cancelar, mover, reformer fuera; caso 20).
   */
  porQuePerdio: MotivoPerdioVisible | null;
  /** Solo con lugar apartado. */
  lugarHasta: Date | null;
  /** El tiempo en cero con el pago sin resolver: «Revisando tu lugar…» en vez del tiempo. */
  revisandoLugar: boolean;
  /** En 'pagada_clase_pendiente'. */
  claseDespues: 'reservar' | 'tomar_mi_lugar' | 'elegir_otra' | null;
  /** Solo en 'cobrada_de_mas': lo que falta por devolver de lo cobrado de más, «Te vamos a devolver $2,100.»; null si nada o si está `enRevision`. */
  devolverCents: number | null;
  /** Solo en 'cobrada_de_mas' y ya devuelto todo: «Te devolvimos $2,100.». */
  devueltoCents: number | null;
  /**
   * Solo en 'cobrada_de_mas': su otra compra está pagada y sin entregar, así que «Ya tenías tu paquete…» sería falso y no se
   * promete devolver («Lo estamos revisando junto con tu otra compra…», DIBUJO-u). Con todo ya devuelto, false (`otraSinEntregar`).
   */
  enRevision: boolean;
  /**
   * Solo en 'cobrada_de_mas' con todo ya devuelto (`devueltoCents`), y solo si su otra compra sigue pagada y sin entregar: dice
   * «Te devolvimos $2,100.» sin «Ya tenías tu paquete…», que sería falso (frase aprobada el 2026-12-22).
   */
  otraSinEntregar?: true;
};

const VACIA: Omit<VistaCompra, 'estado'> = { motivoRechazo: null, porQuePerdio: null, lugarHasta: null, revisandoLugar: false, claseDespues: null, devolverCents: null, devueltoCents: null, enRevision: false };

type Lugar = NonNullable<EntradaEstado['lugar']>;

/**
 * Pagó mientras el lugar seguía apartado y la reserva no se pudo (spec 3b §6.2, «apartado: cualquiera», y §6.3): el lugar
 * terminó `vencido` (el CHECK de G1 le pide `tiempo` y un cierre; `soltado` nunca lleva `tiempo`) y el cobro es de antes
 * de su cierre o del mismo instante. Un vencido cierra en o después de `expiresAt`, así que esto cubre también pagar
 * dentro de su tiempo y en los 2 minutos de espera en cero (caso 19).
 */
const perdioATiempo = (lugar: Lugar, paidAt: Date | null) =>
  lugar.status === 'vencido' && lugar.closedAt !== null && paidAt !== null && paidAt.getTime() <= lugar.closedAt.getTime();

/** Por qué perdió el lugar (spec 3b §4): sale de `close_reason`, solo si es uno de los cuatro que se enseñan. */
const porQuePerdio = (lugar: Lugar | null): MotivoPerdioVisible | null => {
  if (!lugar || (lugar.status !== 'vencido' && lugar.status !== 'soltado') || !lugar.closeReason) return null;
  const r = lugar.closeReason;
  if (r === 'reformer_fuera' && lugar.enUso) return 'clase_llena';
  return (MOTIVOS_PERDIO_VISIBLES as readonly HoldCloseReason[]).includes(r) ? (r as MotivoPerdioVisible) : null;
};

/** Ya pagada: solo se dice por qué perdió el lugar si fue cosa del estudio (caso 20: «la canceló el estudio»). */
const CIERRES_DEL_ESTUDIO: readonly MotivoPerdioVisible[] = ['clase_cancelada', 'clase_movida', 'reformer_fuera', 'clase_llena'];
const porQuePerdioPagada = (lugar: Lugar | null): MotivoPerdioVisible | null => {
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
      // Pagó a tiempo, el lugar venció y luego el estudio movió la clase: `reservarAlPagarTx` no reserva a la hora nueva
      // (`clase_movida`). Se enseña como el lugar soltado por `clase_movida` (spec 3b §5.7), no «perdió el lugar» (Fable 2).
      const movidaTrasVencer = lugar !== null && perdioATiempo(lugar, venta.paidAt) && e.claseMovida;
      if (lugar && perdioATiempo(lugar, venta.paidAt) && !movidaTrasVencer) return vista('pagada_perdio_lugar');
      return vista('pagada_clase_pendiente', {
        claseDespues: e.ofertaViva ? 'tomar_mi_lugar' : e.claseConLugar ? 'reservar' : 'elegir_otra',
        porQuePerdio: movidaTrasVencer ? 'clase_movida' : porQuePerdioPagada(lugar),
      });
    }
    return vista('pagada_sin_clase');
  }

  const cerrada = venta.status === 'vencida' || venta.status === 'cancelada';
  // R15 (DIBUJO-r): cerrada con un pago ya `pagado` y marcado de más. Gana sobre «Confirmando» (aunque otro pago siga en el
  // aire) y sobre «cerrada»: ese dinero sí se cobró y se le devuelve. La anulada (B2) y la pagada siguen arriba como siempre.
  // Llega así la cancelada (`a265222b`, rama del panel) y también la vencida cuando su pago tardío entra con otra compra en
  // línea ya pagada después (decisión M5 del usuario; la programa la rama del panel): ese pago se marca de más, no se entrega.
  const deMas = e.pagadoDeMasCents ?? 0;
  if (cerrada && deMas > 0) {
    const devuelto = e.devueltoDeMasCents ?? 0;
    if (deMas <= devuelto) return vista('cobrada_de_mas', { devueltoCents: devuelto, ...(e.otraSinEntregar && { otraSinEntregar: true as const }) });
    // Su otra compra no se entregó: Gerencia decide cuál de los dos pagos se devuelve; aquí no se promete ninguno (DIBUJO-u).
    return vista('cobrada_de_mas', e.otraSinEntregar ? { enRevision: true } : { devolverCents: deMas - devuelto });
  }
  // Al volver de pagar, un `no_pagado` anotado antes no cuenta: con la pieza abierta, la consulta de cada 15 s anota
  // `no_pagado` (pendiente sin código) mientras ella todavía escribe la tarjeta. Si al volver se creyera, la pantalla
  // diría «Por pagar» justo cuando acaba de pagar: se trata como `sin_respuesta` (revisión aparte de G2). Sin volver de
  // pagar, `no_pagado` sigue siendo «por pagar».
  const sinRespuesta =
    pago !== null &&
    pago.status === 'pendiente' &&
    pago.providerRef !== null &&
    (pago.gatewayState === null || pago.gatewayState === 'sin_respuesta' || (e.vuelveDePagar && pago.gatewayState === 'no_pagado'));
  // Abierta con la pasarela sin responder: «Confirmando» si vuelve de pagar o si la última consulta quedó `sin_respuesta`
  // (la misma que lleva a K2 a responder `confirmando` en vez de cancelarla; pregunta 7, resuelta el 2026-12-19), salvo que
  // esté escribiendo su tarjeta (R29).
  const abiertaSinRespuesta = venta.status === 'abierta' && sinRespuesta && (e.vuelveDePagar || (pago?.gatewayState === 'sin_respuesta' && !e.escribiendo));
  // Con un pago anterior en el aire (P1 vencido sin confirmar su cancelación), abierta (R35) o cerrada: lo mismo.
  if (pago?.gatewayState === 'en_proceso' || abiertaSinRespuesta || e.pagoEnElAire === true || (cerrada && pago?.gatewayState === 'sin_respuesta')) {
    return vista('confirmando');
  }
  if (cerrada) return vista('cerrada');

  // Abierta. La pasarela no acepta su correo (Parte zk): gana sobre los intentos, porque esperar una hora no lo arregla. Su boleto es el
  // de siempre, con lo que pasó con su lugar.
  if (pago && correoNoAceptado(pago)) return vista('correo_no_aceptado', { porQuePerdio: porQuePerdio(lugar), ...delLugar(lugar, now) });
  if (e.rechazosUltimaHora >= TOPE_RECHAZOS_HORA) return vista('muchos_intentos');
  if (!pago || (pago.status === 'pendiente' && pago.providerRef === null)) return vista('sin_abrir');
  if (pago.gatewayState === 'rechazado') {
    return vista('no_paso', { motivoRechazo: pago.failureCode ?? 'tecnico', porQuePerdio: porQuePerdio(lugar), ...delLugar(lugar, now) });
  }
  if (lugar?.status === 'apartado') return vista('por_pagar_con_lugar', delLugar(lugar, now));
  return vista('por_pagar_sin_lugar', { porQuePerdio: porQuePerdio(lugar) });
}
