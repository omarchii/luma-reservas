import { MOTIVOS_RECHAZO, type MotivoRechazo } from '@/db/schema';

/*
 * La pieza de prueba del simulado dentro de Pago (respuesta 2 del usuario, 2026-12-20; T3 paso 5). La app de la alumna no
 * puede llamar a /api/pagos/simulado (el proxy le niega /api/*, `host.ts`, y la CSP de /compra/* con el simulado es
 * `connect-src 'self'`): lo hace una acción de servidor suya. Falla cerrada: en producción, sin el simulado prendido, con
 * otra acción o con una compra que no es suya, no hace nada. Solo mueve el simulado: lo que quede de la compra lo dice
 * después el servidor (`revisarCompra`), nunca esta pieza.
 */

/** Lo que la pieza de prueba puede hacer: pagar, que no pase (con su motivo) y que venza. */
export const ACCIONES_DE_PRUEBA = ['pagar', 'rechazar_intento', 'vencer'] as const;
export type AccionDePrueba = (typeof ACCIONES_DE_PRUEBA)[number];
export type PedidoDePrueba = { accion: AccionDePrueba; motivo?: MotivoRechazo };

/** El pedido del navegador, revisado: una de las tres acciones, y el motivo solo con «no pasa». Si no, null. */
export function leerPedidoDePrueba(raw: unknown): PedidoDePrueba | null {
  if (!raw || typeof raw !== 'object') return null;
  const { accion, motivo } = raw as Record<string, unknown>;
  if (typeof accion !== 'string' || !(ACCIONES_DE_PRUEBA as readonly string[]).includes(accion)) return null;
  if (motivo === undefined) return { accion: accion as AccionDePrueba };
  if (accion !== 'rechazar_intento' || !(MOTIVOS_RECHAZO as readonly unknown[]).includes(motivo)) return null;
  return { accion, motivo: motivo as MotivoRechazo };
}

export type DepsDePrueba = {
  produccion: boolean;
  simuladoPrendido: boolean;
  /** La referencia del último pago pendiente del simulado de esa venta, solo si la venta es de esta alumna. */
  refDe: () => Promise<string | null>;
  mover: (ref: string, pedido: PedidoDePrueba) => Promise<unknown>;
};

/**
 * true si movió el simulado; false si es seguro que no (producción, apagado, pedido raro, venta ajena, o el simulado no la dejó:
 * `AccionSimuladaError`, que lanza antes de mover). Otro error pudo venir después de moverlo: se lanza, y la pieza lo trata
 * como enviado.
 */
export async function pagoDePrueba(deps: DepsDePrueba, raw: unknown): Promise<boolean> {
  if (deps.produccion || !deps.simuladoPrendido) return false;
  const pedido = leerPedidoDePrueba(raw);
  if (!pedido) return false;
  const ref = await deps.refDe();
  if (!ref) return false;
  try {
    await deps.mover(ref, pedido);
    return true;
  } catch (err) {
    if (!(err instanceof Error) || err.name !== 'AccionSimuladaError') throw err;
    console.error('[compra] la pieza de prueba no pudo mover el simulado', err);
    return false;
  }
}

/**
 * Si Pago enseña la pieza de prueba (M4 de la revisión aparte de T3): fuera de producción, con el simulado prendido y solo si
 * el pago pendiente de la compra es del simulado. Con un pago de otra pasarela, nunca: la pieza de prueba no lo movería.
 */
export function muestraPiezaDePrueba(d: { produccion: boolean; simuladoPrendido: boolean; proveedorPendiente: string | null }): boolean {
  return !d.produccion && d.simuladoPrendido && d.proveedorPendiente === 'simulado';
}
