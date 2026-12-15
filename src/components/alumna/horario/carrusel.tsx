'use client';

import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { useDesktop } from '@/lib/use-desktop';

/**
 * La lista de tarjetas: en celular se desplaza y por eso se enfoca con el tabulador; en computadora no. `data-desliza`:
 * recorrerla no regresa de pantalla (`useRegresarDeslizando`). `alCentro` (crítica 1, C6): en celular abre con la tarjeta
 * `data-recomendado` al centro; cada tarjeta se detiene al centro con su `snap-center`.
 */
export function Carrusel({ alCentro = false, ...props }: ComponentProps<'ul'> & { alCentro?: boolean }) {
  const desktop = useDesktop();
  const lista = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const ul = lista.current;
    const li = ul?.querySelector<HTMLElement>(':scope > [data-recomendado]');
    // `null` antes de hidratar: se espera a saber el ancho.
    if (!alCentro || desktop !== false || !ul || !li) return;
    const [u, l] = [ul.getBoundingClientRect(), li.getBoundingClientRect()];
    ul.scrollLeft += l.left + l.width / 2 - (u.left + u.width / 2);
  }, [alCentro, desktop]);
  return <ul data-desliza="" {...props} ref={lista} tabIndex={desktop ? undefined : 0} />;
}
