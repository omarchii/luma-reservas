import { useState } from 'react';

/*
 * El `ventaId` de empezar la compra (R5 del plan): un UUID que se conserva mientras la elección (paquete, clase y reformer)
 * sea la misma, también en el doble toque, y se renueva al cambiarla. El servidor lo usa para no crear dos compras con el
 * mismo pedido. Lo usan Elige tu paquete, sin clases, Paquetes y el lugar apartado.
 */

export type EleccionCompra = { typeId: string; classId?: string; reformerId?: string };
export type VentaId = { id: string; clave: string };

/** La elección como una sola clave: sin clase o sin reformer cuentan como su propia elección. */
export function claveDeEleccion(e: EleccionCompra): string {
  return JSON.stringify([e.typeId, e.classId ?? null, e.reformerId ?? null]);
}

/** El mismo `VentaId` si la elección no cambió; uno nuevo si cambió (o si no había). */
export function siguienteVentaId(anterior: VentaId | null, e: EleccionCompra, nuevo: () => string = () => crypto.randomUUID()): VentaId {
  const clave = claveDeEleccion(e);
  return anterior && anterior.clave === clave ? anterior : { id: nuevo(), clave };
}

/**
 * El `ventaId` de la elección de ahora. Cambia de valor al render siguiente de cambiar la elección (se ajusta el estado
 * durante el render, como pide React para lo que depende de una prop), nunca en medio de un toque.
 */
export function useVentaId(eleccion: EleccionCompra): string {
  const [venta, setVenta] = useState<VentaId>(() => siguienteVentaId(null, eleccion));
  const siguiente = siguienteVentaId(venta, eleccion);
  if (siguiente !== venta) setVenta(siguiente);
  return siguiente.id;
}
