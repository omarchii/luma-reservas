'use client';

import { useEffect, useRef } from 'react';

const KEY = 'luma:aviso';

/** Deja el aviso de «listo» para la siguiente pantalla (cambiar de clase termina en Mis clases). */
export function dejarAviso(texto: string) {
  try {
    sessionStorage.setItem(KEY, texto);
  } catch {
    // Sin almacenamiento (modo privado estricto): se pierde el aviso, no el cambio.
  }
}

/**
 * En Mis clases: al llegar, pasa una vez a `avisar` el aviso que dejó la pantalla anterior. Lo enseña el `AvisoListo` de
 * la pantalla, el mismo de sus otros avisos: si enseguida pasa otra cosa, el nuevo reemplaza a este (nunca dos a la vez).
 */
export function useAvisoAlVolver(avisar: (texto: string) => void) {
  const avisarRef = useRef(avisar);
  useEffect(() => {
    avisarRef.current = avisar;
  });
  useEffect(() => {
    try {
      const t = sessionStorage.getItem(KEY);
      if (!t) return;
      sessionStorage.removeItem(KEY);
      // Se lee una sola vez, ya en el navegador (en el servidor no hay sessionStorage).
      avisarRef.current(t);
    } catch {
      // Igual que arriba.
    }
  }, []);
}
