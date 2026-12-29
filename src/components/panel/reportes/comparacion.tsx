import { TrendingDown, TrendingUp } from 'lucide-react';
import { flecha } from '@/lib/panel/reportes/textos';
import { cn } from '@/lib/utils';

/**
 * Con qué se compara un número: los dos valores, sin restar («En febrero, 75 %»), y la flecha de si subió o bajó (la A,
 * 2026-12-28; `b-cmp`). Si falta uno de los dos (sin periodo anterior o sin de qué dividir), no sale nada.
 */
export function Comparacion({ con, antes, ahora, unidad = '%', className }: { con: string; antes: number | null | undefined; ahora: number | null; unidad?: '%' | 'de cada 100'; className?: string }) {
  if (antes == null || ahora === null) return null;
  const va = flecha(antes, ahora);
  const Icono = va === 'baja' ? TrendingDown : TrendingUp;
  return (
    <p className={cn('flex items-center gap-2 text-[0.9375rem]', className)}>
      {va ? <Icono aria-hidden data-flecha={va} className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} /> : null}
      <span>
        {con}, <span className="inline-block whitespace-nowrap">{`${antes} ${unidad}`}</span>
      </span>
    </p>
  );
}
