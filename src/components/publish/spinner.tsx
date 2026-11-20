import { cn } from '@/lib/utils';

/** Rueda de "cargando". Decorativa: el texto de al lado dice qué pasa. Con movimiento reducido gira más lento en vez de detenerse, para que se note que sigue trabajando (el ! gana a la regla global que acorta las animaciones). */
export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn('inline-block size-6 shrink-0 animate-spin rounded-full motion-reduce:[animation-duration:1.4s]! border-[3px] border-border border-t-foreground', className)} />;
}
