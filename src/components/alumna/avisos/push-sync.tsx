'use client';

import { useEffect } from 'react';
import { removeDeviceAction, saveDeviceAction } from '@/app/alumna/_acciones/avisos';
import { browserEnv, readyRegistration, rememberPushKey, rememberRegistration, setBadge, syncOnOpen } from './push-cliente';

/**
 * Al abrir la app, sin dibujar nada (lecturas 13 y 16): pone al día este aparato para los avisos y el número del
 * ícono, y deja la llave y el service worker en memoria para «Sí, avísame». Usa el service worker que registra el 2b
 * (RegisterServiceWorker); no registra otro. Si algo falla, la app sigue igual.
 */
export function PushSync({ publicKey, unread }: { publicKey: string | null; unread: number }) {
  useEffect(() => {
    setBadge(unread);
  }, [unread]);

  useEffect(() => {
    rememberPushKey(publicKey);
    if (!('serviceWorker' in navigator)) return;
    let cancelled = false;
    void readyRegistration()
      .then((reg) => {
        rememberRegistration(reg);
        return cancelled ? 'nada' : syncOnOpen(browserEnv(), reg, publicKey, { save: saveDeviceAction, remove: removeDeviceAction });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  return null;
}
