/*
 * Por dónde puede pasar cada estado del dinero (spec del dinero §4 y §5.1). La base lo cuida con sus disparadores
 * (A2: `sale_inmutable()`, `payment_inmutable()`, `refund_inmutable()`, `receipt_inmutable()`, `gateway_event_inmutable()`)
 * con estas mismas flechas: si cambia una, cambian las dos. Sin base y sin importar el esquema (va antes que él); D1
 * comprueba que las claves sean las de `src/db/schema/dinero.ts`.
 */

export type EstadoVenta = 'abierta' | 'pagada' | 'vencida' | 'cancelada' | 'anulada';
export type EstadoPago = 'pendiente' | 'pagado' | 'fallido' | 'vencido' | 'anulado';
export type EstadoReembolso = 'pendiente' | 'hecho' | 'fallido';
export type EstadoRecibo = 'vigente' | 'sustituido' | 'cancelado';
export type ResultadoDeAviso = 'aplicado' | 'ignorado' | 'no_cuadra' | 'error';

/** De cada estado, a cuáles puede pasar. Quedarse igual no es una flecha. */
export type Flechas<E extends string> = Readonly<Record<E, readonly E[]>>;

/**
 * La venta: la de caja nace `pagada`; la en línea o por link, `abierta`. `vencida` y `cancelada` todavía pasan a `pagada`
 * si llega el pago (regla 3). `anulada` solo sale de `pagada` (Anular o Rehacer, 3c) y ya no se mueve. Un reembolso no
 * cambia la venta.
 */
export const FLECHAS_VENTA: Flechas<EstadoVenta> = {
  abierta: ['pagada', 'vencida', 'cancelada'],
  pagada: ['anulada'],
  vencida: ['pagada'],
  cancelada: ['pagada'],
  anulada: [],
};

/**
 * El pago: `fallido` o `vencido` pasan a `pagado` si el aviso llega tarde (como pago de más si su venta ya estaba
 * cubierta). `pagado` → `anulado` solo al corregir formas de caja o al marcar «no se cobró»: uno en línea se reembolsa.
 */
export const FLECHAS_PAGO: Flechas<EstadoPago> = {
  pendiente: ['pagado', 'fallido', 'vencido'],
  pagado: ['anulado'],
  fallido: ['pagado'],
  vencido: ['pagado'],
  anulado: [],
};

/**
 * El reembolso: nace `hecho` en caja y al anotar uno externo o un contracargo. `hecho` → `fallido` solo con
 * `reembolso.revertido` (su «D-» queda cancelado). Un `fallido` ya no se mueve: se pide otro, con `retry_of`.
 */
export const FLECHAS_REEMBOLSO: Flechas<EstadoReembolso> = {
  pendiente: ['hecho', 'fallido'],
  hecho: ['fallido'],
  fallido: [],
};

/** El recibo (spec §10, «Correcciones»): sustituido al corregir formas o al rehacer; cancelado al anular o al revertirse su reembolso. */
export const FLECHAS_RECIBO: Flechas<EstadoRecibo> = {
  vigente: ['sustituido', 'cancelado'],
  sustituido: [],
  cancelado: [],
};

/**
 * El resultado de un aviso guardado (spec §3.8): desde vacío se anota uno, una vez (con `processed_at`, salvo `error`).
 * Después solo `error` cambia, al reintentarse, a `aplicado` o `no_cuadra`.
 */
export const FLECHAS_AVISO: Flechas<ResultadoDeAviso> = {
  aplicado: [],
  ignorado: [],
  no_cuadra: [],
  error: ['aplicado', 'no_cuadra'],
};

/** ¿Puede pasar de `de` a `a`? Quedarse en el mismo estado no es pasar. */
export function puedePasar<E extends string>(flechas: Flechas<E>, de: E, a: E): boolean {
  return de !== a && (flechas[de] ?? []).includes(a);
}
