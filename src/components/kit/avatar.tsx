/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { cn } from '@/lib/utils';

/**
 * Foto redonda de una persona (kit .av, 44 px) o, sin foto, su inicial en tinte.
 * Decorativa: el nombre siempre va escrito al lado.
 */
export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  if (src) {
    return <img src={src} alt="" loading="lazy" decoding="async" className={cn('size-11 shrink-0 rounded-full bg-rose object-cover object-[50%_18%]', className)} />;
  }
  return (
    <span aria-hidden className={cn('flex size-11 shrink-0 items-center justify-center rounded-full bg-tint font-medium text-em', className)}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
