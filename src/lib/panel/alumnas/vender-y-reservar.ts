import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import type { Vuelta } from '@/lib/panel/alumnas/guardar-venta';
import { esDeLaMuestra, noSePudo, textoListoRecibida, YA_QUEDO } from '@/lib/panel/alumnas/venta';
import { hayLugarLibre, queDijo, textoGanado } from '@/lib/panel/reservar';

/*
 * «Vender y reservar» (tarea 14): qué hace la hoja con cada respuesta de `guardarVenderYReservar` (alta.ts), sin pantalla.
 * Puro (llega al navegador): la hoja (`VenderYReservar`) hace lo que dice.
 */

/**
 * `listo`: avisa y cierra (`releer`: con «ya había quedado», vuelve a leer la pantalla y avisa `YA_QUEDO`, sin el texto del
 * servidor, que habla de «Vender paquete»; con `bien` la acción ya volvió a leer). `releer-paquetes`: el precio o el paquete
 * cambió, ya no se vende o la muestra ya está tomada: vuelve a leer sus paquetes, con lo elegido y los montos, y enseña el
 * error (`alPaquete`: la muestra tomada, que regresa al paso del paquete). `en-duda`: la red se cayó (o el servidor tronó):
 * vuelve a leer al cerrar. `leer-la-clase`: el lugar ganado o la clase llena: se vuelve a leer la clase y sigue
 * `trasLeerLaClase`. `error`: el texto del servidor (la clase terminó mientras se llenaba la hoja, y los demás).
 */
export type TrasVenderYReservar =
  | { tipo: 'listo'; aviso: string; releer: boolean }
  | { tipo: 'releer-paquetes'; error: string; alPaquete: boolean }
  | { tipo: 'en-duda'; error: string }
  | { tipo: 'leer-la-clase'; q: 'ganado' | 'llena' }
  | { tipo: 'error'; error: string };

export function queHacerTras(
  v: Vuelta<{ reformerNumber: number }>,
  p: { nombre: string; paquete: Pick<PaqueteParaVender, 'name' | 'classes' | 'isTrial'>; time: string },
): TrasVenderYReservar {
  switch (v.tipo) {
    case 'bien':
      // «Listo. Regina tiene un paquete de 12 clases y quedó en el lugar 4 de las 10:00 AM.», con el lugar que dio el servidor.
      return { tipo: 'listo', aviso: textoListoRecibida(p.nombre, p.paquete, v.data.reformerNumber, p.time), releer: false };
    case 'ya-quedo':
      return { tipo: 'listo', aviso: YA_QUEDO, releer: true };
    case 'releer':
      return { tipo: 'releer-paquetes', error: v.mensaje, alPaquete: esDeLaMuestra(v.mensaje) };
    case 'sin-respuesta':
      return { tipo: 'en-duda', error: v.mensaje ?? noSePudo('vender ni reservar') };
    case 'error': {
      const q = queDijo(v.mensaje);
      return q === 'ganado' || q === 'llena' ? { tipo: 'leer-la-clase', q } : { tipo: 'error', error: v.mensaje };
    }
  }
}

/**
 * Tras el lugar ganado o la clase llena, con la clase vuelta a leer (`leida`; null si la red se cayó: se queda la de antes).
 * El lugar elegido siempre se suelta. Sin lugar libre, el tropiezo de la clase llena (aquí no se elige otra clase, M7); con
 * lugar, el paso del lugar, y si se lo ganaron, «Alguien acaba de tomar el lugar N…» (`numero`: el que se pidió). Llena y
 * con lugar otra vez: sin error, la figura al día lo dice (como A8).
 */
export function trasLeerLaClase<C extends Pick<ClaseEquipo, 'lugares'>>(
  q: 'ganado' | 'llena',
  leida: C | null,
  p: { clase: C; numero: number | null },
): { clase: C; paso: 'lugar' | 'llena'; error: string | null } {
  const clase = leida ?? p.clase;
  if (!hayLugarLibre(clase)) return { clase, paso: 'llena', error: null };
  return { clase, paso: 'lugar', error: q === 'ganado' && p.numero !== null ? textoGanado(p.numero) : null };
}
