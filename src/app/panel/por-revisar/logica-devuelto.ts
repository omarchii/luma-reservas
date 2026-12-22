import type { ActionResult } from '@/lib/action-result';
import type { DevueltoFuera } from '@/lib/dinero/devuelto-fuera';
import { formatMXN } from '@/lib/formato-dinero';
import type { CosaDeLaVista } from '@/lib/panel/por-revisar/vista';
import { NO_SE_GUARDO_SIN_RED } from '../inicio/hojas-textos';

/*
 * «Ya se devolvió» (dibujo aprobado el 2026-12-22, 1797934498-7a96; DIBUJO-v §3), sin pantalla: sus textos y lo que hace la
 * hoja con cada respuesta. No mueve dinero: el servidor le pregunta a Conekta y anota solo lo que Conekta confirma.
 */

export const BOTON_DEVUELTO = 'Ya se devolvió';
export const PREGUNTA_DEVUELTO = '¿Ya se devolvió en Conekta?';
export const APOYO_DEVUELTO = 'Aquí solo se anota. El dinero no se mueve.';
export const SI_ANOTARLO = 'Sí, anotarlo';
export const NO_TODAVIA = 'No, todavía no';
/** Mientras pregunta: todavía no se anota nada. */
export const PREGUNTANDO = 'Preguntando a Conekta…';
export const ENTENDIDO = 'Entendido';

/** Lo que contestó el servidor sin anotar nada. «No cuadra» es una sola frase para todos sus motivos (DIBUJO-v §4.5). */
const NO_SE_ANOTO: Record<Exclude<DevueltoFuera['tipo'], 'anotado'>, string> = {
  sin_devolver: 'Conekta todavía no tiene esta devolución. Revisa allá si ya se hizo.',
  pendiente: 'La devolución sigue en proceso en Conekta. Intenta más tarde.',
  sin_respuesta: 'Conekta no contestó y no se anotó nada. Intenta de nuevo.',
  no_cuadra: 'No se pudo anotar: lo que dice Conekta no cuadra con este pago. Avísale a Soporte.',
};

/** El mismo aviso si se anotó ahora o ya lo estaba; con lo que sobra, si sobra (DIBUJO-v §4.9). */
export const listoDevuelto = (faltaCents: number) => `Listo. La devolución ya está anotada.${faltaCents > 0 ? ` Sobran ${formatMXN(faltaCents)}.` : ''}`;

export type TrasPreguntar =
  /** `cerrada`: ya no sobra nada de ese pago y sus tarjetas salen de la lista. */
  | { tipo: 'anotado'; aviso: string; cerrada: boolean }
  /** El error va solo en la hoja; con `choque`, otra persona ya la revisó y solo queda darlo por visto. */
  | { tipo: 'error'; error: string; choque: boolean };

/** Qué hace la hoja con la respuesta de «Sí, anotarlo». `r` null: no llegó respuesta. */
export function trasPreguntar(r: ActionResult<DevueltoFuera> | null): TrasPreguntar {
  if (!r) return { tipo: 'error', error: NO_SE_GUARDO_SIN_RED, choque: false };
  if (!r.ok) return { tipo: 'error', error: r.message, choque: r.code === 'conflict' };
  if (r.data.tipo !== 'anotado') return { tipo: 'error', error: NO_SE_ANOTO[r.data.tipo], choque: false };
  return { tipo: 'anotado', aviso: listoDevuelto(r.data.faltaCents), cerrada: r.data.faltaCents === 0 };
}

/** Las tarjetas que se cierran juntas: la que se tocó y las demás del mismo pago (el cobro de más y sus avisos). */
export const delMismoPago = (cosas: CosaDeLaVista[], de: CosaDeLaVista): string[] =>
  de.pagoPorAnotar === null ? [de.id] : cosas.filter((c) => c.pagoPorAnotar === de.pagoPorAnotar).map((c) => c.id);

type Anotar = {
  accion: (input: { id: string }) => Promise<ActionResult<DevueltoFuera>>;
  id: string;
  /** La sesión vencida no es falta de red (bloque 12): si redirige, no regresa. */
  siRedirige: (e: unknown) => Promise<void>;
  avisarListo: (texto: string) => void;
  /**
   * `pago`: todo quedó anotado y salen las tarjetas de ese pago. `esta`: otra persona ya la revisó; sale solo la que se tocó,
   * porque pudo cerrar una a mano y dejar la otra abierta (la página vuelve a pedir sus datos y lo dice).
   */
  alQuitar: (cuales: 'pago' | 'esta') => void;
  alCerrar: () => void;
};

/** Lo que hace «Sí, anotarlo»: llama a la acción y sigue con su respuesta. Devuelve qué pasó, para que la hoja pinte lo suyo. */
export async function anotarDevuelto({ accion, id, siRedirige, avisarListo, alQuitar, alCerrar }: Anotar): Promise<TrasPreguntar> {
  let r: ActionResult<DevueltoFuera> | null;
  try {
    r = await accion({ id });
  } catch (e) {
    await siRedirige(e);
    r = null;
  }
  const t = trasPreguntar(r);
  if (t.tipo === 'anotado') {
    avisarListo(t.aviso);
    if (t.cerrada) alQuitar('pago');
    alCerrar();
  } else if (t.choque) {
    alQuitar('esta');
  }
  return t;
}
