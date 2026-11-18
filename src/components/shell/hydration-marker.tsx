'use client';

import { useEffect } from 'react';

/**
 * Marca `<html data-hydrated>` cuando React ya tomó la página. Lo esperan las pruebas en navegador:
 * en desarrollo, lo que se escribe antes de eso se pierde. No cambia nada para quien usa el panel.
 */
export function HydrationMarker() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = 'true';
  }, []);
  return null;
}
