import { useCallback, useRef } from 'react';

/*
 * El `ventaId` de empezar la compra (R5 del plan): un UUID que se conserva mientras la elección (paquete, clase y reformer)
 * sea la misma, también en el doble toque, y se renueva al cambiarla. El servidor lo usa para no crear dos compras con el
 * mismo pedido. Lo usan Elige tu paquete, sin clases, Paquetes y el lugar apartado.
 */

export type EleccionCompra = { typeId: string; classId?: string; reformerId?: string };
export type VentaId = { id: string; clave: string };

/** Lo que se usa de `crypto`: `randomUUID` solo existe en un contexto seguro (no en http por la IP de la red local). */
type Azar = { randomUUID?: () => string; getRandomValues: <T extends Uint8Array>(a: T) => T };

/** Un UUID v4: `randomUUID` si está; si no, armado con `getRandomValues` (RFC 9562 §5.4: versión 4, variante 10). */
export function nuevoUuid(c: Azar = globalThis.crypto): string {
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** La elección como una sola clave: sin clase o sin reformer cuentan como su propia elección. */
export function claveDeEleccion(e: EleccionCompra): string {
  return JSON.stringify([e.typeId, e.classId ?? null, e.reformerId ?? null]);
}

/** El mismo `VentaId` si la elección no cambió; uno nuevo si cambió (o si no había). */
export function siguienteVentaId(anterior: VentaId | null, e: EleccionCompra, nuevo: () => string = nuevoUuid): VentaId {
  const clave = claveDeEleccion(e);
  return anterior && anterior.clave === clave ? anterior : { id: nuevo(), clave };
}

/**
 * Devuelve una función que da el `ventaId` de la elección de ahora; se llama en el toque («Continuar», «Comprar otro
 * igual»…), nunca al pintar: así el id solo nace en el navegador y no va en el HTML del servidor. El mismo mientras la
 * elección no cambie (el doble toque manda el mismo); uno nuevo al cambiarla.
 */
export function useVentaId({ typeId, classId, reformerId }: EleccionCompra): () => string {
  const venta = useRef<VentaId | null>(null);
  return useCallback(() => {
    venta.current = siguienteVentaId(venta.current, { typeId, classId, reformerId });
    return venta.current.id;
  }, [typeId, classId, reformerId]);
}
