'use client';

import { useEffect, useState } from 'react';
import { AvisoListo } from '@/components/alumna/aviso-listo';

const KEY = 'luma:aviso';

/** Deja el aviso de «listo» para la siguiente pantalla (cambiar de clase termina en Mis clases). */
export function dejarAviso(texto: string) {
  try {
    sessionStorage.setItem(KEY, texto);
  } catch {
    // Sin almacenamiento (modo privado estricto): se pierde el aviso, no el cambio.
  }
}

/** En Mis clases: enseña una vez el aviso que dejó la pantalla anterior, abajo, con el `AvisoListo` de siempre. */
export function AvisoAlVolver() {
  const [texto, setTexto] = useState<string | null>(null);
  useEffect(() => {
    try {
      const t = sessionStorage.getItem(KEY);
      if (!t) return;
      sessionStorage.removeItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee una sola vez, ya en el navegador (en el servidor no hay sessionStorage)
      setTexto(t);
    } catch {
      // Igual que arriba.
    }
  }, []);
  return <AvisoListo aviso={texto ? { texto, arriba: false, n: 1 } : null} onClose={() => setTexto(null)} />;
}
