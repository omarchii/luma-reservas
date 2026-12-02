'use client';

import type { ComponentProps } from 'react';
import { useDesktop } from '@/components/alumna/use-desktop';

/** La lista de tarjetas: en celular se desplaza y por eso se enfoca con el tabulador; en computadora no. */
export function Carrusel(props: ComponentProps<'ul'>) {
  const desktop = useDesktop();
  return <ul {...props} tabIndex={desktop ? undefined : 0} />;
}
