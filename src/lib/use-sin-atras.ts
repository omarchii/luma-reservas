'use client';

import { useEffect } from 'react';
import { detenerAtras } from './sin-atras';

/** Mientras `activo`, Atrás no saca de la página (`sin-atras.ts`). */
export function useSinAtras(activo: boolean) {
  useEffect(() => (activo ? detenerAtras() : undefined), [activo]);
}
