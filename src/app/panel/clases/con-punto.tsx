import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * El punto medio «·» de la letra, como en el dibujo («Tu clase · llena»), centrado en el espacio de antes del dato (lo que
 * mide « · »). No se lee (texto alterno vacío): para que no se lea dos veces, el que se lee es el de `sr-only`.
 */
const PUNTO = "before:absolute before:top-0 before:right-full before:w-[0.65em] before:text-center before:content-['·'_/_'']";

/**
 * Dos o más datos con su punto en medio («con Cami · 4 de 5 lugares»). Si no caben en un renglón, el que sobra baja entero
 * y el punto no se ve: va en el espacio de antes de cada dato y, al principio de un renglón, queda fuera y recortado. Los
 * datos nunca salen de su caja. El punto que se lee (y se copia) es el de `sr-only`.
 */
export function ConPunto({ partes, className }: { partes: ReactNode[]; className?: string }) {
  return (
    <span className={cn('flex flex-wrap items-baseline gap-x-[0.65em] overflow-x-clip', className)}>
      {partes.map((parte, i) => (
        <span key={i} className={cn('relative max-w-full min-w-0 wrap-anywhere', i > 0 && PUNTO)}>
          {i > 0 && <span className="sr-only"> · </span>}
          {parte}
        </span>
      ))}
    </span>
  );
}
