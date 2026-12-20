'use client';

import { Clock } from 'lucide-react';
import { relojApartadoTexto, relojApartadoVoz } from '@/lib/alumna/compra-textos';
import { segundosRestantes } from '@/lib/alumna/espera-textos';
import { cn } from '@/lib/utils';
import { useHoraServidor } from '../espera/reloj';

/** Con menos de esto, todo el renglón pasa a tierra (respuesta 2 del usuario: «con menos de 2 minutos, en tierra»). */
export const POCO_APARTADO = 120;

const CAMBIO = 'transition-colors duration-200 motion-reduce:transition-none';

/**
 * El tiempo de su lugar apartado mientras paga: «Apartado · te quedan 8:47»; con `corto` (computadora, junto a «Verlo» y al
 * título «Horario»), «Apartado · 6:12». Es el reloj chico de la lista de espera (`.gn-a-rj` y `.gn-b-rj` de las piezas a y
 * b del dibujo): gris de apoyo, 500, con el número en carbón, 600 y de ancho fijo; con menos de 2 minutos todo en tierra,
 * con el color en 200 ms (sin transición con menos movimiento). Sin caja. Corre con la hora del servidor (`ahora`, ISO).
 * El lector oye la frase entera (`relojApartadoVoz`), también en el corto.
 */
export function RelojApartado({ hasta, ahora, corto = false, className }: { hasta: string | Date; ahora: string; corto?: boolean; className?: string }) {
  const servidor = useHoraServidor(ahora);
  const seg = segundosRestantes(typeof hasta === 'string' ? hasta : hasta.toISOString(), servidor);
  const poco = seg < POCO_APARTADO;
  const { antes, numero } = relojApartadoTexto(seg, corto);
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
