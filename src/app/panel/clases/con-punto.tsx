import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** El punto, dibujado a media altura del renglón y a media distancia del dato anterior; no es texto, para que no se lea dos veces. */
const PUNTO =
  "before:absolute before:top-[calc(0.5lh-0.0875em)] before:left-[calc(-0.375rem-0.0875em)] before:size-[0.175em] before:rounded-full before:bg-current before:content-['']";

/**
 * Dos o más datos con su punto en medio («con Cami · 4 de 5 lugares»). Si no caben en un renglón, el que sobra baja entero
 * y el punto no se ve: va en el espacio de antes de cada dato y, al principio de un renglón, queda fuera y recortado. Los
 * datos nunca salen de su caja. El punto que se lee (y se copia) es el de `sr-only`.
 */
export function ConPunto({ partes, className }: { partes: ReactNode[]; className?: string }) {
  return (
    <span className={cn('flex flex-wrap items-baseline gap-x-3 overflow-x-clip', className)}>
      {partes.map((parte, i) => (
        <span key={i} className={cn('relative max-w-full min-w-0 wrap-anywhere', i > 0 && PUNTO)}>
          {i > 0 && <span className="sr-only"> · </span>}
          {parte}
        </span>
      ))}
    </span>
  );
}
