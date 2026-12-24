import type { EmailMessage } from '@/lib/email/drivers';
import { Avisador } from './avisador';
import type { Almacen, Estado } from './cuenta';
import { marcosDe, rutaSegura } from './falla';
import { origenDe } from './origen';
import { DEL_SERVIDOR, clasificar, esAjeno } from './reglas';

/*
 * Por dónde entran las fallas: `onRequestError` (Next) y lo que el código ya anota con `console.error`, que se envuelve una
 * sola vez al arrancar. Nada de aquí lanza ni hace esperar a nadie.
 */
type Enganche = { avisador: Avisador; original: typeof console.error; envuelto: typeof console.error };

// En globalThis: si `register` corre otra vez no se envuelve dos veces, y todos los paquetes de Next ven el mismo.
const enProceso = globalThis as unknown as { __lumaAlertas?: Enganche };

/** Empieza a avisar. Una vez por proceso: false si ya estaba. */
export function instalarAlertas(o: { para: string; almacen: Almacen; enviar: (m: EmailMessage) => Promise<void> }): boolean {
  if (enProceso.__lumaAlertas) return false;
  const original = console.error;
  const avisador = new Avisador({ ...o, decir: (texto) => original.call(console, texto) });
  const envuelto = function (this: unknown, ...args: unknown[]) {
    original.apply(this, args);
    if (enProceso.__lumaAlertas?.avisador !== avisador || avisador.mandando) return;
    try {
      const c = clasificar(args);
      if (!c) return;
      // El renglón donde se anotó: de quién era lo que falló, y el lugar cuando el error no trae el suyo.
      const aqui: { stack?: string } = {};
      Error.captureStackTrace(aqui, envuelto);
      // Las acciones del panel anotan todas en el mismo renglón: cuál fue está al final de la pila de su error.
      const origen = origenDe(args);
      const pila = marcosDe(c.error ?? origen);
      avisador.apuntar({ ...c, datos: c.error === undefined ? args.slice(1) : [c.error], marcos: pila, aqui: [...(origen ? pila.toReversed() : []), ...marcosDe(aqui)], ruta: null });
    } catch {
      // Avisar nunca estorba: lo importante ya quedó en el registro.
    }
  } as typeof console.error;
  enProceso.__lumaAlertas = { avisador, original, envuelto };
  console.error = envuelto;
  return true;
}

/** Para las pruebas: deja `console.error` como estaba. */
export function quitarAlertas() {
  const e = enProceso.__lumaAlertas;
  if (!e) return;
  e.avisador.detener();
  if (console.error === e.envuelto) console.error = e.original;
  enProceso.__lumaAlertas = undefined;
}
export const pendientes = () => enProceso.__lumaAlertas?.avisador.porPasar ?? 0;
export const darVuelta = () => enProceso.__lumaAlertas?.avisador.darVuelta() ?? Promise.resolve();
/** La cuenta guardada, más lo que este proceso no ha podido guardar. null si aquí no se avisa. */
export const verCuenta = (guardado: unknown): Estado | null => enProceso.__lumaAlertas?.avisador.cuenta.ver(guardado, Date.now()) ?? null;

/** Lo de `onRequestError`. De la petición, solo el patrón de su ruta. No devuelve nada que esperar. */
export function alFallarPeticion(err: unknown, contexto: { routePath?: unknown }): void {
  const avisador = enProceso.__lumaAlertas?.avisador;
  if (!avisador || avisador.mandando) return;
  try {
    if (!esAjeno(err)) avisador.apuntar({ ...DEL_SERVIDOR, datos: [err], error: err, marcos: marcosDe(err), aqui: [], ruta: rutaSegura(contexto.routePath) });
  } catch {
    // Igual que arriba.
  }
}
