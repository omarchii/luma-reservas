import { useEffect } from 'react';

/**
 * Si con «Atrás» desde `/compra/*` el navegador devuelve la página tal cual (bfcache), vendría con su botón girando y sus
 * datos viejos: mejor cargarla de nuevo (como `elige-paquete.tsx` y `sin-sesion.ts`).
 */
export function useRecargarAlVolver(activo = true): void {
  useEffect(() => {
    if (!activo) return;
    const alVolver = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', alVolver);
    return () => window.removeEventListener('pageshow', alVolver);
  }, [activo]);
}
