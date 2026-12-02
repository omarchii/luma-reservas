'use client';

import { useEffect } from 'react';

/** Registra el service worker (src/app/alumna/sw.js). Si el navegador no lo admite o algo falla, la app sigue igual. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  }, []);
  return null;
}
