import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { ETIQUETA } from './tarjeta';

/**
 * La cabeza de una pantalla de Reportes (`r-cab`, rep-comun.css): el título, su renglón y, a la derecha, lo que se pase (el
 * periodo). «Reportes» arriba del título, solo hasta 1023: en computadora lo dice «dónde estás». `portada`: sin él.
 */
export function CabezaReporte({ titulo, renglon, portada = false, children }: { titulo: string; renglon?: string; portada?: boolean; children?: ReactNode }) {
  return (
    <header className="reporte-entra flex flex-col leading-[1.4]">
      {portada ? null : <p className={cn(ETIQUETA, 'mb-2 lg:hidden')}>Reportes</p>}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3.5">
        <div className="min-w-0">
          <h1 className="text-[1.875rem] leading-[1.1] ventana:text-[2.5rem]">{titulo}</h1>
          {renglon ? <p className="mt-1.5 text-[0.9375rem] text-muted-ink">{renglon}</p> : null}
        </div>
        {children ? <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">{children}</div> : null}
      </div>
    </header>
  );
}
