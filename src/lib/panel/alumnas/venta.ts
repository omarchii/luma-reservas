import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import type { Pago, PaqueteAVender } from '@/lib/equipo/ventas';

/*
 * Armar lo que se vende (plan de Alumnas, tarea 2). Puro: lo usan las cuatro hojas que venden (desde la ficha, el alta,
 * «Llegó sin reserva» y «Vender y reservar»), en el navegador; del servidor, solo tipos.
 */

/**
 * El id de una venta (C3): nace una vez al montar la hoja (cada apertura monta de nuevo) y se queda en sus reintentos. Si
 * quedó una venta pendiente de esa hoja (la red se cayó sin respuesta: `pendienteDe`, `pendientes.ts`, tarea 4), la hoja
 * reusa ese id en vez de pedir uno nuevo.
 */
export function nuevoVentaId(): string {
  return crypto.randomUUID();
}
/** El id de un alta sin paquete (`altaSchema.altaId`), con la misma regla (también la del pendiente). Dos nombres para que cada hoja diga cuál es. */
export function nuevoAltaId(): string {
  return crypto.randomUUID();
}

/**
 * Lo único que arma lo que se vende: siempre con `vio` (las clases y la vigencia que enseñó la hoja), para que el servidor
 * no dé otra cosa si cambiaron (`PAQUETE_CAMBIO`). El plan de Ajustes lo hace obligatorio después.
 */
export function armarPaquete(p: PaqueteParaVender, ventaId: string, pago: Pago): PaqueteAVender {
  return { ventaId, typeKey: p.key, vio: { clases: p.classes, vigenciaDias: p.validityDays }, pago };
}

/*
 * Copias de `PRECIO_CAMBIO`, `PAQUETE_CAMBIO` y el texto de `ventas.ts:144` (`ventas.ts` lee la base y no llega al
 * navegador; la prueba comprueba que son iguales).
 */
const RELEER: readonly string[] = [
  'El precio de ese paquete cambió. Revísalo antes de cobrar.',
  'Ese paquete cambió. Revísalo antes de seguir.',
  'Ese paquete ya no se vende.',
];
/**
 * Si el error de vender pide volver a leer los paquetes (`paquetesParaVenderAction`): la hoja enseña el precio o el
 * paquete nuevo y se queda con lo elegido y los montos (si el paquete ya no está, vuelve al paso del paquete con el error).
 */
export function pideReleer(mensaje: string): boolean {
  return RELEER.includes(mensaje);
}

/** El paquete elegido, si sigue en la lista y se puede vender (la muestra que ya tomó, no). */
export function paqueteElegido(ps: PaqueteParaVender[], key: string | null): PaqueteParaVender | null {
  if (key === null) return null;
  return ps.find((p) => p.key === key && !p.yaLaTomo) ?? null;
}
