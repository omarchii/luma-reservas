'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/**
 * Campanita con el número de avisos sin leer (kit .ib.bell). Lleva a Avisos; el número lo lleva
 * `useUnreadCount` en el armazón. 48 px para tocarla bien con el dedo.
 */
export function NotificationBell({ count }: { count: number }) {
  const here = usePathname() === '/panel/avisos';
  return (
    <Link
      href="/panel/avisos"
      aria-label={count === 0 ? 'Avisos, ninguno nuevo' : `Avisos, ${count} sin leer`}
      aria-current={here ? 'page' : undefined}
      className={cn(
        'relative grid size-12 shrink-0 place-items-center rounded-full text-ink transition-[background-color,transform] duration-[var(--t-fast)] ease-[var(--e-out)] outline-none hover:bg-tint focus-visible:ring-2 focus-visible:ring-[var(--em)] active:scale-[.92] motion-reduce:transition-none motion-reduce:active:scale-100',
        here && 'bg-tint',
      )}
    >
      <Bell className="size-6" aria-hidden />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute top-0.5 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--hi)] px-1.5 text-[13px] leading-none font-semibold text-[var(--on-hi)] tabular-nums shadow-[0_0_0_2px_var(--bg)]"
        >
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  );
}
