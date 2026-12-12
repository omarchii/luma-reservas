import { guardarPendiente, pendienteDe, soltarPendiente, type Pendiente } from '@/lib/panel/alumnas/pendientes';
import { esDeLaMuestra, esVentaRepetida, nuevoVentaId, pideReleer } from '@/lib/panel/alumnas/venta';

/*
 * Las reglas del dinero de una hoja que vende, sin pantalla (plan de Alumnas, tarea 4, «Las reglas del dinero en esta hoja»,
 * 1, 3, 4 y 6): el `ventaId` de la apertura y qué hacer con cada respuesta del servidor. Puro (llega al navegador): la acción
 * la pasa la hoja. Nada de lo que se manda ni de lo que vuelve va a `console`.
 */

/** El `ventaId` de esta apertura: el de la venta pendiente de esa hoja y esa persona (la red se cayó y se cerró), o uno nuevo. */
export const ventaIdAlAbrir = (llave: string): string => pendienteDe(llave)?.ventaId ?? nuevoVentaId();

/** Lo que responde el servidor (`ActionResult`, solo su forma: ese archivo lee la base). */
type Respuesta<T> = { ok: true; data: T } | { ok: false; message: string };

/**
 * Qué hace la hoja con la respuesta. `bien`: avisa y cierra. `ya-quedo` (`VENTA_REPETIDA`: el mismo `ventaId` con otra
 * venta, la primera sí quedó): vuelve a leer, avisa `YA_QUEDO` y cierra, sin el texto del servidor. `releer` (el precio o el
 * paquete cambió, ya no se vende o la muestra ya está tomada): vuelve a leer los paquetes y enseña el error, con lo elegido y
 * los montos. `error`: el error dentro de la hoja, sin perder nada. `sin-respuesta` (la red se cayó): la venta pudo quedar;
 * queda pendiente con sus ids (la siguiente apertura para la misma persona los reusa), la hoja dice su `noSePudo` y, al
 * cerrar, se vuelve a leer.
 */
export type Vuelta<T> =
  | { tipo: 'bien'; data: T }
  | { tipo: 'ya-quedo' }
  | { tipo: 'releer'; mensaje: string }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'sin-respuesta' };

/**
 * Manda una vez (`mandar`, la acción con lo que armó `ventaParaMandar`) y dice qué hacer. Con cualquier respuesta del
 * servidor, bien o con error, suelta la venta pendiente; sin respuesta, la guarda con la llave de la hoja
 * (`vender:${studentId}`, `alta:${huella}`, …). No reintenta sola: el reintento es un toque de la persona, con los mismos ids.
 */
export async function guardarVenta<T>(llave: string, ids: Pendiente, mandar: () => Promise<Respuesta<T>>): Promise<Vuelta<T>> {
  let r: Respuesta<T>;
  try {
    r = await mandar();
  } catch {
    guardarPendiente(llave, ids);
    return { tipo: 'sin-respuesta' };
  }
  soltarPendiente(llave);
  if (r.ok) return { tipo: 'bien', data: r.data };
  if (esVentaRepetida(r.message)) return { tipo: 'ya-quedo' };
  if (pideReleer(r.message) || esDeLaMuestra(r.message)) return { tipo: 'releer', mensaje: r.message };
  return { tipo: 'error', mensaje: r.message };
}
