'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/** Campanita con el número de avisos sin leer. Solo lo muestra: el número lo lleva `useUnreadCount` en el armazón. */
export function NotificationBell({ count }: { count: number }) {
  const here = usePathname() === '/panel/avisos';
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
