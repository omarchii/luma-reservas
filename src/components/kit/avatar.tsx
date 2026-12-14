/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { inicial } from '@/lib/text';
import { cn } from '@/lib/utils';

/**
 * Foto redonda de una persona (kit .av, 44 px) o, sin foto, su inicial sobre arena (c-av, libre-c.css:6).
 * Decorativa: el nombre siempre va escrito al lado.
 */
export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  if (src) {
    return <img src={src} alt="" loading="lazy" decoding="async" className={cn('size-11 shrink-0 rounded-full bg-rose object-cover object-[50%_18%]', className)} />;
  }
  return (
    <span aria-hidden className={cn('flex size-11 shrink-0 items-center justify-center rounded-full bg-arena font-semibold text-ink', className)}>
      {inicial(name)}
    </span>
  );
}
