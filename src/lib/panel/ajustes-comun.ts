import type { MotionProps } from 'motion/react';
import type { ActionResult } from '@/lib/action-result';
import { CURVA_UI } from '@/lib/curva';
import { GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR } from '@/lib/messages';
import { siRedirige } from '@/lib/panel/sin-sesion';

/*
 * Lo que comparten las pantallas de Ajustes al guardar (spec del panel, sección 9, «Estados de todas»). Puro: lo usa el
 * navegador. `@/lib/action-result` solo como tipo (ese archivo lee la sesión).
 */

/** El error al guardar, como el dibujo (`err3`, p3-linea.js:54). Toma el lugar de los renglones de apoyo (D-54). */
export const NO_SE_GUARDO = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';

/** Lo que no dice qué pasó (falla del servidor o de la red). */
const SIN_DETALLE: ReadonlySet<string> = new Set(['', GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR]);

/** Corre una acción del servidor; si no llega respuesta (sin internet, `fetch` lanza), `null`. */
export async function intentar<T>(accion: () => Promise<T>): Promise<T | null> {
  try {
    return await accion();
  } catch (e) {
    // La sesión se venció: la acción manda a Entrar. No es falta de red: lo que espera se queda esperando (bloque 12).
    await siRedirige(e);
    return null;
  }
}

/** El mensaje dice qué pasó y qué hacer (`UserFacingError`), no solo que algo falló. */
export const conDetalle = (mensaje: string) => !SIN_DETALLE.has(mensaje);

/** El texto del error: el del servidor si dice qué pasó («Alguien cambió esto mientras lo veías.»); si no, el del dibujo. */
export function textoDeFallo(r: { message: string } | null): string {
  return r && conDetalle(r.message) ? r.message : NO_SE_GUARDO;
}

/**
 * Lo de ahora cuando alguien cambió la pieza mientras se veía (`CambioMientrasError` de la 2b: `code: 'conflict'` con
 * `actual`). La pantalla lo pinta en lugar de lo que tenía (spec 9: «con lo nuevo a la vista»).
 */
export function loNuevo<T>(r: ActionResult<unknown> | null): T | null {
  return r && !r.ok && r.code === 'conflict' && r.actual !== undefined ? (r.actual as T) : null;
}

/**
 * «Deshacer» que choca (`loNuevo`): la pantalla se vuelve a leer, para que lo de ahora se vea junto con su aviso (spec 9,
 * «con lo nuevo a la vista»; revisión de los arreglos de E6, M2). Las acciones solo refrescan al guardar bien
 * (`refrescar`, ajustes/actions.ts).
 */
export const refrescaSiChoca =
  <T>(refresca: () => void, accion: () => Promise<ActionResult<T>>) =>
  async (): Promise<ActionResult<T>> => {
    const r = await accion();
    if (loNuevo(r)) refresca();
    return r;
  };

/** La opción elegida da un brinquito (D-47): solo `scale`, 220 ms con la curva única; con movimiento reducido, nada. */
export function brinco(quieta: boolean | null, on: boolean): MotionProps {
  if (quieta) return {};
  return { initial: false, animate: on ? { scale: [0.94, 1] } : { scale: 1 }, transition: { duration: 0.22, ease: CURVA_UI } };
}
