'use client';

import { useEffect } from 'react';
import { seVaAEntrar } from '@/lib/panel/sin-sesion';

/** Con cambios sin guardar, el navegador avisa al cerrar o recargar la pestaña. Lo demás (enlaces, la ✕, el gesto, el buscador) lo pregunta `PreguntaAlSalir`, que usa este. */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      // La sesión se cerró y ya se va a Entrar (bloque 12): sin preguntar.
      if (seVaAEntrar()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
