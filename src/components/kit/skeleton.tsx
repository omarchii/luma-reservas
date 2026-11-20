import { cn } from '@/lib/utils';

/**
 * Bloque "cargando" (kit .sk): tinte con un brillo que lo cruza. Con "reducir movimiento" se queda quieto.
 * Da el tamaño con `className` (por ejemplo `h-4 w-1/2`, o un arco con `rounded-[99px_99px_8px_8px]`).
 */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('luma-skel min-h-4 rounded-[10px]', className)} />;
}
