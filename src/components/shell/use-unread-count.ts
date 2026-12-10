'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { almacenDeSesion, olvidarCampana } from '@/lib/panel/campanita';
import { olvidarUltimas } from '@/lib/panel/ultimas-alumnas';

const EVERY_MINUTE = 60_000;

/** Número que manda el servidor y la hora en que se calculó: si cambia `at`, gana el del servidor aunque sea el mismo número. */
export type UnreadStamp = { n: number; at: number };

function announce(n: number) {
  return n === 1 ? 'Llegó un aviso. Tienes 1 sin leer.' : `Llegó un aviso. Tienes ${n} sin leer.`;
}

/**
 * Único dueño del número de avisos sin leer (las dos campanitas solo lo muestran).
 * Consulta cada minuto, al volver a la pestaña y al cambiar de página; nunca dos consultas a la vez.
 * Devuelve también el texto para anunciar al lector de pantalla cuando el número sube.
 */
export function useUnreadCount(initial: UnreadStamp) {
  const pathname = usePathname();
  const router = useRouter();
  const [count, setCount] = useState(initial.n);
  const [stamp, setStamp] = useState(initial.at);
  if (initial.at !== stamp) {
    setStamp(initial.at);
    setCount(initial.n);
  }

  // Solo se anuncia cuando el número sube, no al cargar ni al bajar.
  const [last, setLast] = useState(count);
  const [message, setMessage] = useState('');
  if (count !== last) {
    setLast(count);
    setMessage(count > last ? announce(count) : '');
  }

  // Sesión terminada: no se vuelve a consultar en esta página.
  const ended = useRef(false);

  // Depende de `stamp`: si el servidor manda un número nuevo, se cancela la consulta que salió antes.
  useEffect(() => {
    if (ended.current) return;
    let alive = true;
    let busy = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const controller = new AbortController();

    const start = () => {
      if (timer === undefined && !ended.current) timer = setInterval(refresh, EVERY_MINUTE);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
        start();
      } else {
        stop();
      }
    };
    async function refresh() {
      if (busy || ended.current || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const res = await fetch('/api/avisos', { cache: 'no-store', signal: controller.signal });
        if (!alive) return;
        if (res.status === 401) {
          // Se acabó la sesión: se deja de consultar y el servidor la manda a Entrar. Se borra la marca de la
          // campanita, como al cerrar sesión, para que se meza al volver a entrar en esta pestaña, y las últimas alumnas
          // abiertas (la tableta es de varias personas).
          ended.current = true;
          olvidarCampana(almacenDeSesion());
          olvidarUltimas();
          stop();
          document.removeEventListener('visibilitychange', onVisibility);
          router.refresh();
          return;
        }
        if (res.ok) setCount(((await res.json()) as { unread: number }).unread);
      } catch {
        // Sin internet: se queda el número anterior y se intenta en el siguiente minuto.
      } finally {
        busy = false;
      }
    }

    if (document.visibilityState === 'visible') {
      void refresh();
      start();
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      stop();
      controller.abort();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [pathname, router, stamp]);

  return { count, message };
}
