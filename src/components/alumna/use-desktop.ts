'use client';

import { useSyncExternalStore } from 'react';
import { DESKTOP_MQ } from '@/lib/breakpoints';

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP_MQ);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/** ¿La ventana mide 1024 px o más? Decide el ancho de la ventana, no el aparato. Vale null en el servidor y antes de hidratar. */
export function useDesktop(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP_MQ).matches,
    () => null,
  );
}
