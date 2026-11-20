'use client';

import { useEffect } from 'react';
import { LETRA_COOKIE } from '@/lib/accounts/text-size-cookie';

/**
 * Aplica el tamaño de letra elegido como atributo `data-letra` de la página y lo guarda en la cookie
 * para la siguiente carga (ver LETRA_SCRIPT).
 */
export function TextSizeAttr({ value }: { value: string }) {
  useEffect(() => {
    if (value === 'normal') delete document.documentElement.dataset.letra;
    else document.documentElement.dataset.letra = value;
    document.cookie = `${LETRA_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
    // Al salir del panel (por ejemplo al cerrar sesión) la página ya no conserva el tamaño.
    return () => {
      delete document.documentElement.dataset.letra;
    };
  }, [value]);
  return null;
}
