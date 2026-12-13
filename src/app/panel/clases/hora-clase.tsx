import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

/**
 * La hora de una clase en su tarjeta o renglón (`.d-h`, libre-d.css:7-8): serif, con «AM» chico en Outfit 600 de 12, apagado
 * (sobre arena, `sobreArena`, en carbón). La usan el Inicio (clases-hoy.tsx) y el día de Clases (vista-dia.tsx): una sola pieza
 * (decisión del usuario del 2026-12-12, la del Inicio; ELECCIONES-P9, decisión 3 del J3).
 *
 * Tachada (cancelada): el número a .55 y no al .5 del dibujo (p9-inicio.css:23), por contraste (la letra grande pide 3:1; como
 * `BoletoClase`); sobre arena, a .6 (con .55 no llega). «AM» se queda en su gris entero: a .55 daría 2.4:1 y la letra chica
 * pide 4.5:1 (decisión del usuario del 2026-12-12). Por eso se apaga con el color y no con `opacity`, que también apagaría
 * «AM». Una raya por pieza, de 1.5 y en carbón entero, cada una a su altura: puesta en toda la hora, en «AM» (de otro tamaño)
 * caería debajo. `leading-none` va al final: antes del tamaño, `cn` lo quita.
 *
 * `numeroTachado`: clases que se suman al número tachado. El Inicio lo sube a .7 donde la hora mide 22 (la tarjeta angosta de
 * 1024 con el menú abierto): a ese tamaño cuenta como letra normal y pide 4.5:1 (decisión del usuario del 2026-12-12).
 */
export function HoraClase({
  time,
  tachada = false,
  sobreArena = false,
  numeroTachado,
  className,
}: {
  time: string;
  tachada?: boolean;
  sobreArena?: boolean;
  numeroTachado?: string;
  className: string;
}) {
  const [hm, ap] = timeLabel(time).split(' ');
  const raya = tachada && 'line-through decoration-ink decoration-[1.5px]';
  return (
    <b className={cn('font-heading font-normal whitespace-nowrap', className, 'leading-none')}>
      {/* Sin tachar, el número va suelto, como iba en Clases: un `span` en línea con `leading-none` mide más alto que su renglón
          y se «encima» con lo de arriba al medir (`nadaCortado`), aunque no se vea. */}
      {tachada ? <span className={cn(raya, sobreArena ? 'text-ink/60' : 'text-ink/55', numeroTachado)}>{hm}</span> : hm}
      <span className={cn('ml-[0.3125rem] font-sans text-[0.75rem] font-semibold tracking-[.12em]', sobreArena ? 'text-ink' : 'text-muted-ink', raya)}>{ap}</span>
    </b>
  );
}
