import { cn } from '@/lib/utils';

/** Rueda de "cargando". Decorativa: el texto de al lado dice qué pasa. */
export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn('inline-block size-6 shrink-0 animate-spin rounded-full border-[3px] border-border border-t-foreground', className)} />;
}
