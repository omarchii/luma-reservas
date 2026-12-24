import { CircleHelp } from 'lucide-react';
import { Avatar } from '@/components/kit/avatar';
import { formatMXN } from '@/lib/formato-dinero';
import type { CosaDeLaVista } from '@/lib/panel/por-revisar/vista';
import { cn } from '@/lib/utils';

/**
 * Quién, cuánto y cuándo (`.p16-de`, p16.css:21-28): su inicial en el círculo arena de 44; sin alumna, el círculo de línea. En
 * la tarjeta y en la hoja «Ya se devolvió».
 */
export function DatosDeCosa({ c, className }: { c: Pick<CosaDeLaVista, 'alumna' | 'montoCents' | 'cuando'>; className?: string }) {
  return (
    <div className={cn('grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3', className)}>
      {c.alumna ? (
        <Avatar name={c.alumna.nombre} className="row-span-2" />
      ) : (
        <span aria-hidden className="row-span-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-ink shadow-[inset_0_0_0_1.5px_var(--line-2)]">
          <CircleHelp className="size-5" strokeWidth={1.8} />
        </span>
      )}
      {/* `.p16-n` (p16.css:25): 16 sin interlineado propio, con el 1.4 de la página (`.pn`, libre-linea.css:6). */}
      <b className="self-end text-base leading-[1.4] font-medium wrap-anywhere">{c.alumna ? c.alumna.nombre : 'No sabemos de quién\u00a0es'}</b>
      {c.montoCents !== null ? <b className="col-start-3 row-span-2 row-start-1 font-heading text-2xl leading-none font-normal whitespace-nowrap">{formatMXN(c.montoCents)}</b> : null}
      <em className="col-start-2 self-start text-[0.875rem] text-muted-ink not-italic">{c.cuando}</em>
    </div>
  );
}
