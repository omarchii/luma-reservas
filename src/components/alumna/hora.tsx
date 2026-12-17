import { cn } from '@/lib/utils';

/**
 * La hora como en el diseño (`hora()` de pantallas.js): «10:00» en Young Serif y «AM» chica y espaciada. `time` es "10:00".
 * `apagada`: la clase que no se puede reservar (llena, «Ya pasó», «Reservas cerradas»). Baja el color de cada texto, no la
 * opacidad del bloque: la hora en carbón al 60 % (3.95:1, letra grande) y «AM/PM» al 70 % (5.33:1); `mas-2c.css:87-94`, G22.
 */
export function Hora({ time, className, apagada = false }: { time: string; className?: string; apagada?: boolean }) {
  const [h, m] = time.split(':').map(Number);
  return (
    <span className={cn('font-heading text-(length:--a-l-hora) leading-[1.1] whitespace-nowrap tabular-nums', apagada && 'text-ink/60', className)}>
      {h % 12 || 12}:{String(m).padStart(2, '0')}
      <small className={cn('ml-[5px] font-sans text-xs font-semibold tracking-[.08em]', apagada ? 'text-ink/70' : 'text-(--a-txt2)')}>{h < 12 ? 'AM' : 'PM'}</small>
    </span>
  );
}
