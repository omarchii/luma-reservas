import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import type { Pago } from '@/lib/equipo/ventas';
import type { Vuelta } from '@/lib/panel/alumnas/guardar-venta';
import { abajoDeLaBoleta, avisoVentaGuardada, esDeLaMuestra, noSePudo, textoListoRecibida, textoListoVenta, YA_QUEDO, type AvisoGuardada, type ConPaquete } from '@/lib/panel/alumnas/venta';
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
 * `trasLeerLaClase`. `error`: el texto del servidor (la clase terminó mientras se llenaba la hoja, y los demás). `guardada`:
 * ya había quedado con otra forma de pago (caso 15 del dinero): la hoja se queda y avisa con cuál (`AvisoVentaGuardada`),
 * vuelve a leer la pantalla; `lugar`, el de la reserva que quedó (si el servidor lo dijo).
 */
export type TrasVenderYReservar =
  | { tipo: 'listo'; aviso: string; releer: boolean }
  | { tipo: 'guardada'; aviso: AvisoGuardada; lugar: number | null }
  | { tipo: 'releer-paquetes'; error: string; alPaquete: boolean }
  | { tipo: 'en-duda'; error: string }
  | { tipo: 'leer-la-clase'; q: 'ganado' | 'llena' }
  | { tipo: 'error'; error: string };

/** Ya había quedado: con otra forma de pago, el aviso en la hoja (caso 15); si no, el de arriba (`YA_QUEDO`) y se cierra. */
function yaQuedo(v: Extract<Vuelta<unknown>, { tipo: 'ya-quedo' }>, mandado: Pago | null | undefined) {
  const aviso = mandado ? avisoVentaGuardada(v.guardada, mandado) : null;
  return aviso ? ({ tipo: 'guardada', aviso, lugar: v.guardada?.lugar ?? null } as const) : ({ tipo: 'listo', aviso: YA_QUEDO, releer: true } as const);
}

/** `mandado`: el pago que se acaba de mandar (para el caso 15). */
export function queHacerTras(
  v: Vuelta<{ reformerNumber: number }>,
  p: { nombre: string; paquete: Pick<PaqueteParaVender, 'name' | 'classes' | 'isTrial'>; time: string; mandado?: Pago | null },
): TrasVenderYReservar {
  switch (v.tipo) {
    case 'bien':
      // «Listo. Regina tiene un paquete de 12 clases y quedó en el lugar 4 de las 10:00 AM.», con el lugar que dio el servidor.
      return { tipo: 'listo', aviso: textoListoRecibida(p.nombre, p.paquete, v.data.reformerNumber, p.time), releer: false };
    case 'ya-quedo':
      return yaQuedo(v, p.mandado);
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
 * con lugar otra vez: sin error, la figura al día lo dice (como A8). **Llena y la clase no se pudo volver a leer:** el
 * tropiezo de la clase llena, como Reservar (`trasFallo`, reservar.ts): con los lugares de antes regresaría a «¿En qué
 * lugar?» sin error y con lugares viejos (revisión adversaria del dinero, 4).
 */
export function trasLeerLaClase<C extends Pick<ClaseEquipo, 'lugares'>>(
  q: 'ganado' | 'llena',
  leida: C | null,
  p: { clase: C; numero: number | null },
): { clase: C; paso: 'lugar' | 'llena'; error: string | null } {
  const clase = leida ?? p.clase;
  if (!hayLugarLibre(clase) || (q === 'llena' && !leida)) return { clase, paso: 'llena', error: null };
  return { clase, paso: 'lugar', error: q === 'ganado' && p.numero !== null ? textoGanado(p.numero) : null };
}

/*
 * «Venderle solo el paquete» (dibujo de lo apartado de Alumnas, parte 2, tarjeta 2, aprobado el 2026-12-12): la clase se
 * llenó y se le vende el paquete sin reservar (`guardarSoloElPaquete`, alta.ts). Es la venta de la ficha: sus textos (la
 * boleta y el «Listo») son los de vender desde la ficha, con lo que ya tiene (`ConPaquete`, de su ficha). **Solo con su ficha
 * ya leída** (`ofreceSoloElPaquete`; revisión adversaria del dinero, 3): sin ella (lenta, falló o sin `alumnas.ver`) no se
 * sabe si tiene un paquete vigente, y tratarla como sin nada haría que la boleta y el «Listo» mintieran sobre el vencimiento.
 */

/** Abajo en la boleta de «¿Cómo paga …?» al venderle solo el paquete: cuándo vence o que espera su turno (como la ficha). */
export const abajoSoloElPaquete = (f: ConPaquete, p: PaqueteParaVender, hoy: string) => abajoDeLaBoleta(f, p, hoy);

/** Qué hace la hoja con la respuesta de vender solo el paquete: lo mismo que «Vender y reservar», sin clase que volver a leer. */
export type TrasSoloElPaquete = Exclude<TrasVenderYReservar, { tipo: 'leer-la-clase' }>;

export function queHacerTrasSoloElPaquete(v: Vuelta<unknown>, p: { nombre: string; paquete: PaqueteParaVender; tiene: ConPaquete; hoy: string; mandado?: Pago | null }): TrasSoloElPaquete {
  switch (v.tipo) {
    case 'bien':
      return { tipo: 'listo', aviso: textoListoVenta(p.nombre, p.tiene, p.paquete, p.hoy), releer: false };
    case 'ya-quedo':
      return yaQuedo(v, p.mandado);
    case 'releer':
      return { tipo: 'releer-paquetes', error: v.mensaje, alPaquete: esDeLaMuestra(v.mensaje) };
    case 'sin-respuesta':
      return { tipo: 'en-duda', error: v.mensaje ?? noSePudo('guardar') };
    case 'error':
      return { tipo: 'error', error: v.mensaje };
  }
}

/**
 * «Venderle solo el paquete» sale solo para quien puede vender o dar cortesía (el servidor lo vuelve a revisar al vender) y
 * con su ficha ya leída (`tiene`, null mientras no). Si no, la clase llena ofrece solo «Ver las clases de este día», la
 * otra opción del dibujo aprobado.
 */
export const ofreceSoloElPaquete = (puede: { vender: boolean; cortesia: boolean } | null | undefined, tiene: ConPaquete | null) =>
  !!puede && !!tiene && (puede.vender || puede.cortesia);
