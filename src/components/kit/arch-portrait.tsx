/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { cn } from '@/lib/utils';

const SIZES = {
  // Lista del equipo: arco chico con esquinas de abajo más cerradas (kit .mrow .arch).
  sm: 'w-12 rounded-[999px_999px_8px_8px]',
  md: 'w-24 rounded-[999px_999px_var(--r-m)_var(--r-m)]',
  lg: 'w-[150px] rounded-[999px_999px_var(--r-m)_var(--r-m)]',
} as const;

/**
 * Retrato en arco de una coach (kit .arch), en proporción 3:4. Sin foto, el arco queda en arena con "Sin foto".
 * `alt` vacío ("") si el nombre ya está escrito junto al retrato.
 */
export function ArchPortrait({ src, alt, size = 'md', className }: { src?: string | null; alt: string; size?: keyof typeof SIZES; className?: string }) {
  return (
    <span className={cn('relative block aspect-[3/4] flex-none overflow-hidden', SIZES[size], src ? 'bg-rose' : 'bg-arena', className)}>
      {src ? (
        <img src={src} alt={alt} loading="lazy" decoding="async" className="size-full object-cover object-[50%_18%]" />
      ) : (
        // Sin foto no hay <img> ni alt: "Sin foto" se lee como texto (en el chico, solo para lector de pantalla).
        <span className={cn('grid size-full place-items-center text-center text-muted-foreground', size === 'sm' ? 'sr-only' : 'p-2 text-base')}>Sin foto</span>
      )}
    </span>
  );
}
