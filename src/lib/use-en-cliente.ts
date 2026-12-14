'use client';

import { useSyncExternalStore } from 'react';

const sinCambios = () => () => {};

/**
 * ¿Ya se pinta en el navegador? false en el servidor y al hidratar (entrada directa o recarga), true cuando se monta
 * ya en el navegador (al navegar dentro de la app). No cambia después. Para leer algo del navegador al montar sin
 * descuadrar la hidratación.
 */
export function useEnCliente(): boolean {
  return useSyncExternalStore(sinCambios, () => true, () => false);
}
