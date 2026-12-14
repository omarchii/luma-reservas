import { GENERIC_ERROR } from '@/lib/messages';
import { empiezaIntento, pendienteDe, respondioIntento, type Pendiente } from '@/lib/panel/alumnas/pendientes';
import type { VentaGuardada } from '@/lib/equipo/ventas';
import { esDeLaMuestra, esVentaGuardada, esVentaRepetida, nuevoVentaId, pideReleer } from '@/lib/panel/alumnas/venta';
import { siRedirige } from '@/lib/panel/sin-sesion';

/*
 * Las reglas del dinero de una hoja que vende, sin pantalla (plan de Alumnas, tarea 4, «Las reglas del dinero en esta hoja»,
 * 1, 3, 4 y 6): el `ventaId` de la apertura y qué hacer con cada respuesta del servidor. Puro (llega al navegador): la acción
 * la pasa la hoja. Nada de lo que se manda ni de lo que vuelve va a `console`.
 */

/**
 * El `ventaId` de esta apertura: el de la venta pendiente de esa hoja y esa persona (va en camino o se quedó sin respuesta
 * hace menos de `PENDIENTE_MINUTOS`, pendientes.ts), o uno nuevo.
 */
export const ventaIdAlAbrir = (llave: string): string => pendienteDe(llave)?.ventaId ?? nuevoVentaId();

/** Lo que responde el servidor (`ActionResult`, solo su forma: ese archivo lee la base). */
type Respuesta<T> = { ok: true; data: T } | { ok: false; message: string; actual?: unknown };

/**
 * Qué hace la hoja con la respuesta. `bien`: avisa y cierra. `ya-quedo` (`VENTA_REPETIDA`: el mismo `ventaId` con otra
 * venta, la primera sí quedó): vuelve a leer, avisa `YA_QUEDO` y cierra, sin el texto del servidor; con `guardada` (lo que
 * el servidor dice de esa venta, si es de la misma alumna: caso 15 del dinero), la hoja se queda y dice con qué forma quedó
 * (`avisoVentaGuardada`). `releer` (el precio o el
 * paquete cambió, ya no se vende o la muestra ya está tomada): vuelve a leer los paquetes y enseña el error, con lo elegido y
 * los montos. `error`: el error dentro de la hoja, sin perder nada. `sin-respuesta` (la red se cayó): la venta pudo quedar;
 * queda pendiente con sus ids (la siguiente apertura para la misma persona los reusa), la hoja dice su `noSePudo` y, al
 * cerrar, se vuelve a leer.
 */
export type Vuelta<T> =
  | { tipo: 'bien'; data: T }
  | { tipo: 'ya-quedo'; guardada?: VentaGuardada }
  | { tipo: 'releer'; mensaje: string }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'sin-respuesta'; mensaje?: string };

/**
 * Manda una vez (`mandar`, la acción con lo que armó `ventaParaMandar`) y dice qué hacer. Lo usan las cuatro hojas que
 * venden (4, 9, 13 y 14), cada una con su llave (`vender:${studentId}`, `alta:${huella}`, `llego:${classId}:${huella}`,
 * `vender-y-reservar:${studentId}:${classId}`) y sus ids de la apertura (`ventaIdAlAbrir`; el alta suma `altaId`).
 *
 * - **Antes de mandar**, la venta queda pendiente con sus ids: si la hoja se cierra mientras guarda (✕, Esc, tocar fuera)
 *   y se vuelve a abrir antes de la respuesta, `ventaIdAlAbrir` da el mismo id y el servidor nunca hace dos ventas.
 * - **Con respuesta del servidor:** si la venta quedó (`bien`, o la repetida: `ya-quedo`), se suelta. Si no quedó (`releer`
 *   o `error`), se suelta solo si no hay otro intento con ese id en camino o sin respuesta (ese pudo quedar).
 * - **Sin respuesta** (la red se cayó, `sin-respuesta`): sigue pendiente; la hoja dice su `noSePudo` y, al cerrarse (o si
 *   ya estaba cerrada), vuelve a leer lo de la persona (`router.refresh()`). **`GENERIC_ERROR` cuenta igual** (el servidor
 *   tronó sin saber si guardó): `sin-respuesta` con `mensaje`, que la hoja enseña en lugar de su `noSePudo`.
 * - La pendiente vive en el `sessionStorage` de la pestaña (`pendientes.ts`): aguanta recargar mientras va en camino.
 * - **Caduca** a los `PENDIENTE_MINUTOS` (15) de su último intento: la siguiente venta, otro día, sale con id nuevo y
 *   nunca toma la vieja por la misma (revisión adversaria del dinero, 1).
 * - **Si la llave cambia al guardar** (el alta con el celular corregido): `pendienteDe(llaveNueva)` antes de mandar, y la
 *   llave de antes con intentos sin respuesta no se pisa (ver `pendientes.ts`).
 * - Una respuesta que llega tarde nunca toca la pendiente de otra venta (otro id) ni revive una que ya se soltó.
 * - No reintenta sola: el reintento es un toque de la persona, con los mismos ids.
 *
 * `esRepetida`: cómo dice el servidor «ese id ya quedó con otros datos» (por omisión, `VENTA_REPETIDA` de vender); el alta
 * pasa el suyo.
 */
export async function guardarVenta<T>(
  llave: string,
  ids: Pendiente,
  mandar: () => Promise<Respuesta<T>>,
  { esRepetida = esVentaRepetida }: { esRepetida?: (mensaje: string) => boolean } = {},
): Promise<Vuelta<T>> {
  empiezaIntento(llave, ids);
  let r: Respuesta<T>;
  try {
    r = await mandar();
  } catch (e) {
    // Con la sesión vencida, la acción manda a Entrar antes de hacer nada (bloque 12): la hoja se queda guardando hasta que
    // aparece Entrar. La venta sigue pendiente con su id: al volver, la misma (el servidor nunca hace dos).
    await siRedirige(e);
    return { tipo: 'sin-respuesta' };
  }
  // `GENERIC_ERROR` (action-result.ts): algo tronó en el servidor sin decir qué (la base se cayó al guardar y la segunda
  // lectura de `unaSolaVez` tampoco pudo): la venta pudo quedar. Cuenta como sin respuesta: no se suelta.
  if (!r.ok && r.message === GENERIC_ERROR) return { tipo: 'sin-respuesta', mensaje: r.message };
  const repetida = !r.ok && esRepetida(r.message);
  respondioIntento(llave, ids.ventaId, r.ok || repetida);
  if (r.ok) return { tipo: 'bien', data: r.data };
  if (repetida) return !r.ok && esVentaGuardada(r.actual) ? { tipo: 'ya-quedo', guardada: r.actual } : { tipo: 'ya-quedo' };
  if (pideReleer(r.message) || esDeLaMuestra(r.message)) return { tipo: 'releer', mensaje: r.message };
  return { tipo: 'error', mensaje: r.message };
}
