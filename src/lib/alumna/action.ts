import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import type { ActionResult } from '@/lib/action-result';
import { errorSummary } from '@/lib/alumna/safe-log';
import { getAlumna } from '@/lib/alumna/session';
import type { Alumna } from '@/lib/alumna/student';
import { MUESTRA_YA_USADA, MuestraOtraCuentaError } from '@/lib/booking/muestra';
import { CONCURRENT_CHANGE, UserFacingError, isConcurrencyFailure } from '@/lib/errors';
import { GENERIC_ERROR, SESSION_CLOSED } from '@/lib/messages';

export { SESSION_CLOSED };

type Options = {
  /** También para una alumna que aún no completa sus datos (la acción que los guarda). */
  allowIncomplete?: boolean;
  /**
   * Lleva datos personales (Tus datos) o de salud: si falla, al registro del servidor solo va el tipo de error y
   * el código de Postgres, nunca lo escrito. Un error de Drizzle trae en su mensaje (y en su pila) los valores de la consulta.
   */
  sensitive?: boolean;
  /** La pantalla de aceptar los textos (leerlos y aceptarlos) corre aunque tenga textos pendientes. */
  allowTextosPendientes?: boolean;
  /** Conócete › Guardar: corre con sus datos ya completos aunque le falte Conócete (es la que lo termina). */
  allowConocete?: boolean;
};

/**
 * Envuelve cada acción de servidor de la alumna: lee quién es de su sesión (nunca de lo que manda el
 * navegador) y traduce los errores a palabras simples.
 */
export async function runAlumnaAction<T>(fn: (alumna: Alumna) => Promise<T>, opts: Options = {}): Promise<ActionResult<T>> {
  const alumna = await getAlumna();
  if (!alumna) return { ok: false, message: SESSION_CLOSED };
  if (!alumna.profileComplete && !opts.allowIncomplete) return { ok: false, message: 'Primero completa tus datos.' };
  // Con sus datos guardados pero un paso de la primera vez pendiente (Conócete), las pantallas la mandan a Entrar (el
  // armazón y requireAlumna): las acciones dicen lo mismo, salvo las de ese paso (F8 de la revisión 5a).
  if (alumna.firstTime && !opts.allowIncomplete && !(opts.allowConocete && alumna.firstTime.key === 'conocete')) {
    return { ok: false, message: 'Primero completa tus datos.' };
  }
  if (alumna.textosPendientes && !opts.allowTextosPendientes) return { ok: false, message: 'Primero acepta los textos que cambiaron.' };
  try {
    return { ok: true, data: await fn(alumna) };
  } catch (err) {
    // redirect() y notFound() lanzan un error especial de Next: sigue su camino.
    unstable_rethrow(err);
    // La muestra que otra cuenta con su celular ya tomó: por su clase, nunca por su texto (el del equipo nombra a otra).
    if (err instanceof MuestraOtraCuentaError) return { ok: false, message: MUESTRA_YA_USADA };
    if (err instanceof UserFacingError) return { ok: false, message: err.message, field: err.field };
    if (isConcurrencyFailure(err)) return { ok: false, message: CONCURRENT_CHANGE };
    // Un error de la base puede traer dentro lo que se iba a guardar.
    if (opts.sensitive) console.error('[alumna] falló una acción con datos personales:', errorSummary(err));
    else console.error(err);
    return { ok: false, message: GENERIC_ERROR };
  }
}
