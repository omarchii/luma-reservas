'use client';

import { useEffect } from 'react';

/** Con cambios sin guardar, el navegador avisa al cerrar o recargar la pestaña. Lo demás (enlaces, la ✕, el gesto, el buscador) lo pregunta `PreguntaAlSalir`, que usa este. */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
