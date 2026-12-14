'use client';

import type { ComponentProps } from 'react';
import { useDesktop } from '@/lib/use-desktop';

/**
 * La lista de tarjetas: en celular se desplaza y por eso se enfoca con el tabulador; en computadora no. `data-desliza`:
 * recorrerla no regresa de pantalla (`useRegresarDeslizando`).
 */
export function Carrusel(props: ComponentProps<'ul'>) {
  const desktop = useDesktop();
  return <ul data-desliza="" {...props} tabIndex={desktop ? undefined : 0} />;
}
