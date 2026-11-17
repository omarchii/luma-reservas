'use client';

import { Home, Lock, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { NAV_ITEMS, type NavItem } from './nav-items';

const ICONS = { home: Home, users: Users };

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== '/panel' && pathname.startsWith(href + '/'));
}

function NavEntry({ item, allowed, pathname, compact }: { item: NavItem; allowed: boolean; pathname: string; compact?: boolean }) {
  const Icon = ICONS[item.icon];
  const base = compact
    ? 'flex min-h-12 flex-1 flex-col items-center justify-center gap-1 px-1 text-xs'
    : 'flex min-h-12 items-center gap-3 rounded-xl px-4 text-base';
  if (!allowed) {
    // Sin acceso: se ve, con el motivo escrito (no depende de tooltip) y se lee como "Usuarios, sin acceso".
    return (
      <div className={cn(base, 'cursor-not-allowed py-1 text-muted-foreground')}>
        <Icon className="size-5 shrink-0" aria-hidden />
        <span className={cn('flex flex-col', compact && 'items-center text-center')}>
          <span>
            {item.label}
            <span className="sr-only">, sin acceso</span>
          </span>
          <span aria-hidden className={cn('leading-tight', compact ? 'text-xs' : 'text-sm')}>
            Pídele acceso a una dueña
          </span>
        </span>
        {!compact && <Lock className="ml-auto size-4 shrink-0" aria-hidden />}
      </div>
    );
  }
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={cn(base, active ? 'bg-secondary font-medium text-foreground' : 'text-muted-foreground hover:bg-muted')}
    >
      <Icon className="size-5" aria-hidden />
      <span>{item.label}</span>
    </Link>
  );
}

export function Shell({ member, children }: { member: { name: string; permissions: PermissionKey[] }; children: React.ReactNode }) {
  const pathname = usePathname();
  const perms = new Set(member.permissions);
  const allowed = (item: NavItem) => item.permission === null || perms.has(item.permission);
  const initial = member.name.trim().charAt(0).toUpperCase();
  const onAccount = pathname === '/panel/cuenta';

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[16rem_1fr]">
      <aside className="hidden border-r border-border bg-card md:flex md:min-h-dvh md:flex-col md:gap-2 md:p-5">
        <p className="mb-6 px-4 font-heading text-2xl">LÜMA</p>
        <nav aria-label="Menú principal">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <NavEntry item={item} allowed={allowed(item)} pathname={pathname} />
              </li>
            ))}
          </ul>
        </nav>
        <Link
          href="/panel/cuenta"
          aria-current={onAccount ? 'page' : undefined}
          className={cn('mt-auto flex min-h-12 items-center gap-3 rounded-xl px-4 hover:bg-muted', onAccount && 'bg-secondary font-medium')}
        >
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">{initial}</span>
          <span className="truncate">{member.name}</span>
        </Link>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between border-b border-border bg-card px-4 py-3 md:hidden">
          <p className="font-heading text-xl">LÜMA</p>
          <Link
            href="/panel/cuenta"
            aria-current={onAccount ? 'page' : undefined}
            className={cn('flex min-h-12 items-center gap-2 rounded-full border border-border bg-background pl-1 pr-4 text-base', onAccount && 'ring-2 ring-ring')}
          >
            <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">{initial}</span>
            Mi cuenta
          </Link>
        </header>

        <main className="flex-1 px-4 pb-28 pt-6 md:px-10 md:pb-10 md:pt-10">{children}</main>

        <nav aria-label="Menú inferior" className="fixed inset-x-0 bottom-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
          <ul className="flex">
            {NAV_ITEMS.filter((i) => i.mobileBar).map((item) => (
              <li key={item.href} className="flex flex-1">
                <NavEntry item={item} allowed={allowed(item)} pathname={pathname} compact />
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
