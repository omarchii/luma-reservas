import { cn } from '@/lib/utils';

/**
 * Cuándo es la clase, con lo que da `cuandoEmpieza`: «Sigue en 8 min», «En clase» o «Ya terminó» con su punto tierra
 * (`d-cu-t`, libre-d.css:17-18; sobre arena, la letra en carbón), que late mientras sigue o está en curso (:530); lo demás,
 * sin punto. Lo usan la cabecera de una clase y «La que sigue».
 */
export function Cuando({ texto, punto, className }: { texto: string; punto: boolean; className?: string }) {
  if (!punto) return <span className={className}>{texto}</span>;
  return (
    <span className={cn('inline-flex items-center gap-[0.4375rem] font-medium whitespace-nowrap', className)}>
      <i
        aria-hidden
        className={cn(
          'relative size-2 shrink-0 rounded-full bg-em',
          texto !== 'Ya terminó' && "motion-safe:after:absolute motion-safe:after:inset-0 motion-safe:after:animate-ping motion-safe:after:rounded-full motion-safe:after:bg-em motion-safe:after:[animation-duration:2.2s] motion-safe:after:content-['']",
        )}
      />
      {texto}
    </span>
  );
}
