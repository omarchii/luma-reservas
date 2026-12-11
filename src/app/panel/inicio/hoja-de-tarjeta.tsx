'use client';

import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';

/** Las tarjetas que se contestan en una hoja: «Revisar» de una pausa y «Llamarle» (spec, sección 6). */
export type TarjetaConHoja = Extract<Tarjeta, { tipo: 'pausa' | 'no_se_entero' }>;

export type HojaDeTarjetaProps = {
  /** La tarjeta que se tocó; null, cerrada. Siempre montada: mientras la hoja baja, ella guarda lo que enseñaba. */
  tarjeta: TarjetaConHoja | null;
  alCerrar: () => void;
  /** Ya se contestó (o ya no aplica): la tarjeta se va y el foco pasa a la que sigue. Cierra también. */
  alQuitar: () => void;
};

/**
 * El lugar de las hojas de «Te esperan». PENDIENTE: la tarea 15 pone aquí las suyas (contestar una pausa y «no se ha
 * enterado»), según `tarjeta.tipo`. Hasta entonces no pinta nada y esos dos botones no abren nada.
 */
export function HojaDeTarjeta(props: HojaDeTarjetaProps) {
  void props;
  return null;
}
