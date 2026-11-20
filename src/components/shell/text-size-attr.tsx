'use client';

import { useEffect } from 'react';

/** Aplica el tamaño de letra elegido como atributo `data-letra` de la página (ver el script en línea del layout). */
export function TextSizeAttr({ value }: { value: string }) {
  useEffect(() => {
    if (value === 'normal') delete document.documentElement.dataset.letra;
    else document.documentElement.dataset.letra = value;
  }, [value]);
  return null;
}
