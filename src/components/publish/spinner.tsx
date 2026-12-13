import { cn } from '@/lib/utils';

/** Rueda de "cargando". Decorativa: el texto de al lado dice qué pasa. Con movimiento reducido gira más lento en vez de detenerse, para que se note que sigue trabajando (el ! gana a la regla global que acorta las animaciones). */
export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn('inline-block size-6 shrink-0 animate-spin rounded-full motion-reduce:[animation-duration:1.4s]! border-[3px] border-border border-t-foreground', className)} />;
}

/**
 * El aro del panel (bloque 11, punto 8; `piezas-2026-12-12\plantilla.html`, `.k-aro-pro .aro`): aro completo tenue (35 % del color
 * de la letra) con un tramo marcado, de 18 y trazo 2, una vuelta en .8 s; con movimiento reducido, en 2.4 s. Toma el color de
 * donde está (carbón, marfil sobre el botón principal, tierra en un aviso). Lleva `animate-spin` para que las fotos lo detengan
 * (`RUEDA_QUIETA`). La alumna sigue con su `Spinner` y sus clases: esta pieza es del panel.
 */
export function Aro({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block size-[18px] shrink-0 animate-spin rounded-full border-2 border-current/35 border-t-current [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]!',
        className,
      )}
    />
  );
}
