'use client';

import { useSyncExternalStore } from 'react';
import { VENTANA_MQ } from '@/lib/breakpoints';

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(VENTANA_MQ);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/** ¿Las hojas salen como ventana al centro (600 px o más, D-66)? Vale null en el servidor y antes de hidratar: como celular. */
export function useVentana(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(VENTANA_MQ).matches,
    () => null,
  );
}
