import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Dos o más datos con su punto en medio («con Cami · 4 de 5 lugares»). Si no caben en un renglón, el que sobra baja entero
 * y el punto no se ve: va en el aire de la izquierda de cada dato y, al principio de un renglón, ese aire queda recortado.
 */
export function ConPunto({ partes, className }: { partes: ReactNode[]; className?: string }) {
  return (
    <span className="block overflow-x-clip">
      <span className={cn('-ml-3 flex flex-wrap items-baseline', className)}>
        {partes.map((parte, i) => (
          <span key={i} className="relative max-w-full min-w-0 pl-3 wrap-anywhere">
            {i > 0 && <span className="absolute left-0 w-3 text-center whitespace-pre"> · </span>}
            {parte}
          </span>
        ))}
      </span>
    </span>
  );
}
