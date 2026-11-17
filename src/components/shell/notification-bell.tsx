'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const EVERY_MINUTE = 60_000;

/** Campanita con el número de avisos sin leer. Se actualiza cada minuto, al volver a la pestaña y al cambiar de página. */
export function NotificationBell({ initial }: { initial: number }) {
  const pathname = usePathname();
  const [count, setCount] = useState(initial);
  // Si el servidor manda otro número (por ejemplo tras marcar avisos como leídos), gana ese.
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setCount(initial);
  }

  useEffect(() => {
    let alive = true;
    let busy = false; // Nunca más de una consulta a la vez.
    let timer: ReturnType<typeof setInterval> | undefined;
    const controller = new AbortController();

    const refresh = async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const res = await fetch('/api/avisos', { cache: 'no-store', signal: controller.signal });
        if (res.ok && alive) setCount(((await res.json()) as { unread: number }).unread);
      } catch {
        // Sin internet: se queda el número anterior y se intenta en el siguiente minuto.
      } finally {
        busy = false;
      }
    };
    const start = () => {
      if (timer === undefined) timer = setInterval(refresh, EVERY_MINUTE);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    // Con la pestaña escondida no se consulta; al volver se consulta de inmediato.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
        start();
      } else {
        stop();
      }
    };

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
  }, [pathname]);

  const here = pathname === '/panel/avisos';
  return (
    <Link
      href="/panel/avisos"
      aria-label={count === 0 ? 'Avisos, ninguno nuevo' : `Avisos, ${count} sin leer`}
      aria-current={here ? 'page' : undefined}
      className={cn('relative flex size-12 shrink-0 items-center justify-center rounded-full hover:bg-muted', here && 'bg-secondary')}
    >
      <Bell className="size-6" aria-hidden />
      {count > 0 && (
        <span aria-hidden className="absolute -right-0.5 -top-0.5 min-w-6 rounded-full bg-primary px-1.5 text-center text-sm font-medium leading-6 text-primary-foreground">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  );
}
