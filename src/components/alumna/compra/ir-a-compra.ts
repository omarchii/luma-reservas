import type { ActionResult } from '@/lib/action-result';
import type { CompraEmpezada } from '@/lib/compra/empezar';
import type { OpcionCompra } from '@/lib/compra/opciones';
import { bajoRuta } from '@/lib/rutas';

/*
 * La ida a la compra y la salida (T1). A `/compra/*` se entra y se sale siempre con carga completa (spec 3b §3 y §11.4, caso
 * 9; R2 del plan): la CSP abierta a la pasarela solo vive en esa página, y una navegación del router la llevaría a las demás.
 * Nunca `<Link>` ni `router.push` hacia o desde la compra.
 */

/** Entra a su compra: «Continuar», «Comprar otro igual», las tarjetas y «Comprar», «Pagar», «Seguir con mi compra», el renglón «confirmándose». */
export function irACompra(saleId: string): void {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- la carga completa es a propósito (spec 3b §3, R2)
  window.location.assign(`/compra/${encodeURIComponent(saleId)}`);
}

/** Si la pantalla es la de una compra (`/compra/<id>`): ahí el menú y la barra salen con carga completa (R2). */
export function enCompra(pathname: string): boolean {
  return bajoRuta(pathname, '/compra');
}

/** Sale de la compra: «Regresar», la ✕, el menú y el riel, «Elegir mi clase», «Elegir otra hora», «Escribir al estudio»… */
export function salirDeCompra(href: string): void {
  window.location.assign(href);
}

/** Lo que hace la pantalla con la respuesta de empezar la compra. */
export type QueHacer =
  | { ir: string }
  | { hoja: 'clase_llena' | 'clase_cerrada' }
  | { salon: true }
  | { precioNuevo: OpcionCompra }
  | { recargar: true }
  | { error: 'red' | 'muchas_compras' }
  | { error: 'generico'; mensaje: string };

/**
 * Una acción que no respondió (sin señal: la promesa se rechaza) da null, como en el resto de la app (`.catch(() => null)`
 * de `oferta.tsx`, `hoja-dato.tsx`). Así `queHacer` distingue «sin internet» de un error que sí contestó.
 */
export function sinRedEsNull<T>(p: Promise<ActionResult<T>>): Promise<ActionResult<T> | null> {
  return p.catch(() => null);
}

/**
 * Cada respuesta de `empezarCompraAccion`, a lo que hace la pantalla (plan, T1 paso 4, con las respuestas 6 y 7 del usuario):
 * empezó → a la compra (también con el pago sin abrir: la página enseña «No se abrió el pago»); `ya_pagada` y `confirmando`
 * → a esa compra (sin ella, recarga); `lugar_tomado` → al salón; clase llena o cerrada → su hoja; `paquete_cambio` → el
 * precio nuevo, sin hoja; `no_se_vende`, `cobros_apagados`, `muestra_en_estudio` y `algo_cambio` → recarga;
 * `muchas_compras` → su error (el texto de muchos intentos); `null` (no respondió) → sin internet; otro error → el mensaje
 * que trajo la acción (el genérico, «Tu sesión se cerró…»).
 */
export function queHacer(r: ActionResult<CompraEmpezada> | null): QueHacer {
  if (r === null) return { error: 'red' };
  if (!r.ok) return { error: 'generico', mensaje: r.message };
  const c = r.data;
  if (c.ok) return { ir: c.saleId };
  if (c.motivo === 'paquete_cambio') return { precioNuevo: c.nuevo };
  switch (c.motivo) {
    case 'ya_pagada':
    case 'confirmando':
      return c.saleId ? { ir: c.saleId } : { recargar: true };
    case 'lugar_tomado':
      return { salon: true };
    case 'clase_llena':
    case 'clase_cerrada':
      return { hoja: c.motivo };
    case 'muchas_compras':
      return { error: 'muchas_compras' };
    case 'no_se_vende':
    case 'cobros_apagados':
    case 'muestra_en_estudio':
    case 'algo_cambio':
      return { recargar: true };
  }
}
