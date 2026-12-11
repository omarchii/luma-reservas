'use client';

import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { HojaNoSeEntero } from './hoja-no-se-entero';
import { HojaPausa } from './hoja-pausa';

/** Las tarjetas que se contestan en una hoja: «Revisar» de una pausa y «Llamarle» (spec, sección 6). */
export type TarjetaConHoja = Extract<Tarjeta, { tipo: 'pausa' | 'no_se_entero' }>;

export type HojaDeTarjetaProps = {
  /** La tarjeta que se tocó; null, cerrada. Siempre montadas: mientras la hoja baja, ella guarda lo que enseñaba. */
  tarjeta: TarjetaConHoja | null;
  /** Hay otra alumna con el mismo nombre en «Te esperan». */
  conApellido: boolean;
  ahora: Date;
  alCerrar: () => void;
  /**
   * Ya se contestó (o ya no aplica): esa tarjeta se va y el foco pasa a la que sigue. Cierra también, si sigue abierta: con la
   * respuesta en camino la persona pudo cerrarla y abrir otra.
   */
  alQuitar: (t: TarjetaConHoja) => void;
};

/** Las hojas de «Te esperan», según la tarjeta que se tocó. */
export function HojaDeTarjeta({ tarjeta, ...p }: HojaDeTarjetaProps) {
  return (
    <>
      <HojaPausa tarjeta={tarjeta?.tipo === 'pausa' ? tarjeta : null} {...p} />
      <HojaNoSeEntero tarjeta={tarjeta?.tipo === 'no_se_entero' ? tarjeta : null} {...p} />
    </>
  );
}
