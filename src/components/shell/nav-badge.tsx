import { cn } from '@/lib/utils';

const SIZES = {
  // Menú lateral, hoja "Más" y Publicar del celular.
  md: 'h-[1.375rem] min-w-[1.375rem] px-1.5 text-sm',
  // Sobre el icono de la barra del celular, donde hay poco lugar.
  sm: 'h-[1.125rem] min-w-[1.125rem] px-1 text-xs',
} as const;

/**
 * Número junto a un destino (por revisar, sin leer, sin publicar). Solo se ve: el número completo va en el
 * nombre del enlace ("Equipo, 1 por revisar"). Arriba de `max` se ve "99+" (o "9+" donde no cabe más).
 */
export function NavBadge({ n, max = 99, size = 'md', className }: { n: number; max?: number; size?: keyof typeof SIZES; className?: string }) {
  return (
    <span aria-hidden className={cn('inline-grid shrink-0 place-items-center rounded-full bg-[var(--hi)] leading-none font-semibold text-[var(--on-hi)] tabular-nums', SIZES[size], className)}>
      {n > max ? `${max}+` : n}
    </span>
  );
}
