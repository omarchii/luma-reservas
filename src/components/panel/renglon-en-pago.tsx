import { Timer } from 'lucide-react';
import { studioTime, timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

/**
 * El lugar apartado mientras una alumna paga en línea (`d-al p16-ap`, p16.css:50-60 y 68; DIBUJO-q.md §4.12): en vez de su
 * inicial, el círculo punteado de 40 con el cronómetro de 20 en tierra; su nombre completo y «Apartado mientras paga»; a la
 * derecha, hasta qué hora. No se toca: no es botón ni liga. El tiempo no corre: se dice con la hora.
 * `forma`: `salon`, la tarjeta de una alumna en celular y, en computadora, el renglón con su línea arriba (`.pn.pc`, :68);
 * `tarjeta`, la de celular en todo ancho (las hojas de cancelar y mover la clase, donde lo afectado va en tarjetas, como sus
 * números); `renglon`, la de computadora en todo ancho (dentro de una lista de renglones, «No cabe en su clase»), sin su
 * línea: la pone la lista. Las dos son la forma aprobada en el salón (respuesta 3 del usuario, ELECCIONES-COMPRA.md; T7).
 * `nombre` en `null`: sin «Ver alumnas», «No cabe en su clase» no dice nombres (decisión del usuario, 2026-12-20).
 */
export function RenglonEnPago({ nombre, hasta, forma = 'salon' }: { nombre: string | null; hasta: Date; forma?: 'salon' | 'tarjeta' | 'renglon' }) {
  const tarjeta = 'rounded-[1.375rem] bg-surface pr-3 pl-1.5 shadow-card';
  return (
    <li
      data-lugar="pago"
      className={cn(
        'flex min-h-16 flex-nowrap items-center gap-3 py-2',
        forma === 'salon' && cn(tarjeta, 'lg:rounded-none lg:border-t lg:border-line lg:bg-transparent lg:px-0 lg:shadow-none'),
        forma === 'tarjeta' && tarjeta,
        forma === 'renglon' && 'px-0',
      )}
    >
      <span
        aria-hidden
        className={cn('grid size-10 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line-2 text-em', forma === 'salon' && 'ml-1.5 lg:ml-0', forma === 'tarjeta' && 'ml-1.5')}
      >
        <Timer className="size-5" strokeWidth={1.8} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left leading-[1.3] wrap-anywhere">
        {nombre !== null && <b className="text-base font-medium">{nombre}</b>}
        <em className="text-[0.875rem] text-pretty text-muted-ink not-italic">Apartado mientras paga</em>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-px text-right leading-[1.3]">
        <em className="text-[0.8125rem] text-muted-ink not-italic">hasta las</em>
        <b className="text-[0.9375rem] font-medium whitespace-nowrap">{timeLabel(studioTime(hasta))}</b>
      </span>
    </li>
  );
}
