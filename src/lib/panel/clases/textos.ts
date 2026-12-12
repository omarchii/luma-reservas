import { GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR } from '@/lib/messages';
import { elDia } from './dia';
import { siRedirige } from '@/lib/panel/sin-sesion';

/** Lo que no dice qué pasó (falla del servidor o de la red): la hoja pone su frase («No se pudo …»). */
const SIN_DETALLE: ReadonlySet<string> = new Set(['', GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR]);

/** El mensaje no dice qué pasó (falló el servidor o la red): volver a intentar puede servir («Intentar de nuevo»). */
export const sinDetalle = (m: string) => SIN_DETALLE.has(m);

/**
 * El texto del error de una hoja de Clases (spec 3, «el error va solo»): el del servidor cuando dice qué pasó y qué hacer
 * (`UserFacingError`: «A esa hora ya hay otra clase.»); si no, la frase de la hoja. `null`: no llegó respuesta.
 */
export function textoDeFallo(r: { message: string } | null, propio: string): string {
  return r && !SIN_DETALLE.has(r.message) ? r.message : propio;
}

/**
 * Tras guardar, ¿lo de atrás pudo quedar viejo? Sí, si no llegó respuesta (pudo guardarse) o si el servidor dijo algo que la
 * pantalla no sabía; tras un error general, no: volver a leer podría tumbarla. Lo que sale bien ya la trae al día.
 */
export const dejaVieja = (r: { ok: true } | { ok: false; message: string } | null) => r === null || (!r.ok && !sinDetalle(r.message));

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

/** No llegó respuesta (`intentar` dio `null`): `no` es lo que no se pudo, sin punto («No se pudo cancelar»). */
export const sinInternet = (no: string) => `${no}. Revisa tu internet y vuelve a intentar.`;

/** « y les avisamos a las 4 alumnas», para el «Listo» de lo que les llega a otras. */
export const yLesAvisamos = (n: number) => (n <= 0 ? '' : n === 1 ? ' y le avisamos a una alumna' : ` y les avisamos a las ${n} alumnas`);

/** «Hoy» o «El jueves 10», al empezar una frase. */
export const cuandoEsElDia = (dia: string, hoy: string) => (dia === hoy ? 'Hoy' : `El ${elDia(dia)}`);
