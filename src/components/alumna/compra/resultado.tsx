import type { CompraParaAlumna } from '@/lib/compra/leer';

/*
 * El resultado de la compra pagada (`pagada_*`, O4: «Pago listo», «Tu pago sí pasó» y «Reserva hecha»). Lo llena T4 (tanda
 * 2) con su dibujo (`o-listo-*`, `o-hecha-*`). Este es solo su punto de enganche: la página de la compra ya lo pinta con
 * lo que T4 necesita, y hasta entonces no enseña nada que no esté dibujado.
 */

export type ResultadoProps = {
  compra: CompraParaAlumna;
  /** La hora del servidor al pintar (ISO). */
  ahora: string;
  /** El WhatsApp del estudio con el mensaje de «Un pago o mi paquete» (D5), o null si no hay. */
  escribirUrl: string | null;
};

export function Resultado({ compra }: ResultadoProps) {
  return <div data-resultado-compra={compra.vista.estado} />;
}
