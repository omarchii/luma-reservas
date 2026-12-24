'use client';

import { Clock } from 'lucide-react';
import { relojApartadoTexto, relojApartadoVoz, type FormaReloj } from '@/lib/alumna/compra-textos';
import { segundosRestantes } from '@/lib/alumna/espera-textos';
import { cn } from '@/lib/utils';
import { useHoraServidor } from '../espera/reloj';

/** Con menos de esto, todo el renglón pasa a tierra (respuesta 2 del usuario: «con menos de 2 minutos, en tierra»). */
export const POCO_APARTADO = 120;

/** `.go-rj{transition:color .2s ease}`: la curva `ease` del dibujo (M9); con menos movimiento, sin transición. */
const CAMBIO = 'transition-colors duration-200 ease-[ease] motion-reduce:transition-none';

/**
 * El tiempo de su lugar apartado mientras paga: «Apartado · te quedan 8:47»; en el horario, junto a un título que ya dice
 * «apartado», «Te quedan 6:12» o solo «6:12» (`forma`, R31). Corre con la hora del servidor (`ahora`, ISO). El lector oye la
 * frase entera (`relojApartadoVoz`) en todas. Sin caja. Con menos de 2 minutos, todo en tierra; el color cambia en 200 ms (sin
 * transición con menos movimiento).
 *
 * - `chico` (por omisión): el reloj chico de la lista de espera (`.gn-a-rj` y `.gn-b-rj` de las piezas a y b): 14 px, gris
 *   de apoyo y 500, ícono de 14, el número en carbón, 600 y de ancho fijo; con poco tiempo en tierra (`--l-tierra-o`, `em`).
 * - `boleto`: el renglón del boleto de Pago (`.go-rj` de `mas-3e-o.css:38-43`): a todo el ancho, 14 px en carbón, ícono de
 *   16 y separación de 8, el número a la derecha en Young Serif de 17 px, 400 y de ancho fijo; con poco tiempo todo el
 *   renglón en `--l-tierra` (#b2665a, el `em-photo` de la app; DIBUJO-o, decisión 4: «todo el renglón pasa a tierra»).
 */
export function RelojApartado({
  hasta,
  ahora,
  forma = 'completo',
  variante = 'chico',
  className,
}: {
  hasta: string | Date;
  ahora: string;
  forma?: FormaReloj;
  variante?: 'chico' | 'boleto';
  className?: string;
}) {
  const servidor = useHoraServidor(ahora);
  const seg = segundosRestantes(typeof hasta === 'string' ? hasta : hasta.toISOString(), servidor);
  const poco = seg < POCO_APARTADO;
  const { antes, numero } = relojApartadoTexto(seg, forma);
  if (variante === 'boleto') {
    return (
      <span role="timer" aria-label={relojApartadoVoz(seg)} className={cn('flex w-full items-center gap-2 text-sm leading-[1.45]', CAMBIO, poco ? 'text-em-photo' : 'text-ink', className)}>
        <Clock aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
        <span>{antes.trimEnd()}</span>
        <b className={cn('ml-auto font-heading text-[17px] leading-none font-normal tabular-nums', CAMBIO, poco ? 'text-em-photo' : 'text-ink')}>{numero}</b>
      </span>
    );
  }
  return (
    <span role="timer" aria-label={relojApartadoVoz(seg)} className={cn('inline-flex items-center gap-[5px] text-sm leading-[1.45] font-medium whitespace-nowrap', CAMBIO, poco ? 'text-em' : 'text-(--a-txt2)', className)}>
      <Clock aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
      <span>
        {antes}
        <b className={cn('font-semibold tabular-nums', CAMBIO, poco ? 'text-em' : 'text-ink')}>{numero}</b>
      </span>
    </span>
  );
}
