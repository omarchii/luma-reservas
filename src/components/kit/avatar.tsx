'use client';

/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { useState } from 'react';
import { FOTOS_GOOGLE } from '@/lib/security-headers';
import { inicial } from '@/lib/text';
import { cn } from '@/lib/utils';

/**
 * Foto redonda de una persona (kit .av, 44 px) o, sin foto o si no carga, su inicial sobre arena (c-av, libre-c.css:6).
 * Decorativa: el nombre siempre va escrito al lado. `sinFoto`: clases que van solo en la inicial (el fondo que cambia).
 */
export function Avatar({ name, src, className, sinFoto }: { name: string; src?: string | null; className?: string; sinFoto?: string }) {
  // La que falló, no un sí o no: si le llega otra foto, la intenta.
  const [rota, setRota] = useState<string | null>(null);
  if (src && src !== rota) {
    return (
      <img
        // Si falló antes de que React tomara la página, `onError` ya no llega: ahí está completa y sin ancho.
        ref={(img) => {
          if (img?.complete && img.naturalWidth === 0) setRota(src);
        }}
        onError={() => setRota(src)}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        // Las de Google (las de las alumnas que entran con su cuenta) pueden dar 403 si se les dice de qué página se piden.
        referrerPolicy={src.startsWith(`${FOTOS_GOOGLE}/`) ? 'no-referrer' : undefined}
        className={cn('size-11 shrink-0 rounded-full bg-rose object-cover object-[50%_18%]', className)}
      />
    );
  }
  return (
    <span aria-hidden className={cn('flex size-11 shrink-0 items-center justify-center rounded-full bg-arena font-semibold text-ink', className, sinFoto)}>
      {inicial(name)}
    </span>
  );
}
