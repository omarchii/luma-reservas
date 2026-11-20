'use client';

import { useEffect } from 'react';
import { applyTextSize } from '@/lib/accounts/text-size-cookie';

/**
 * Aplica el tamaño de letra elegido como atributo `data-letra` de la página y lo guarda en la cookie
 * para la siguiente carga (ver LETRA_SCRIPT). Quien escribe ambos es applyTextSize, también desde Mi cuenta.
 */
export function TextSizeAttr({ value }: { value: string }) {
  useEffect(() => {
    applyTextSize(value);
    // Al salir del panel (por ejemplo al cerrar sesión) la página ya no conserva el tamaño.
    return () => {
      delete document.documentElement.dataset.letra;
    };
  }, [value]);
  return null;
}
