import { cn } from '@/lib/utils';

/** La hora como en el diseño (`hora()` de pantallas.js): «10:00» en Young Serif y «AM» chica y espaciada. `time` es "10:00". */
export function Hora({ time, className }: { time: string; className?: string }) {
  const [h, m] = time.split(':').map(Number);
  return (
    <span className={cn('font-heading text-[30px] leading-[1.1] whitespace-nowrap tabular-nums', className)}>
      {h % 12 || 12}:{String(m).padStart(2, '0')}
      <small className="ml-[5px] font-sans text-xs font-semibold tracking-[.08em] text-(--a-txt2)">{h < 12 ? 'AM' : 'PM'}</small>
    </span>
  );
}
