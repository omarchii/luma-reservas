'use client';

import { ChevronRight, ExternalLink, Globe, LogOut } from 'lucide-react';
import Link from 'next/link';
import { Sheet } from '@/components/kit/sheet';
import { useSignOut } from '@/lib/hooks/use-sign-out';
import { SITE_HOST, SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { NavBadge } from './nav-badge';
import { NAV_ICONS } from './nav-icons';
import { badgeText, isActive, type NavItem } from './nav-items';
import { PersonAvatar } from './person-avatar';
import type { SidePerson } from './side-nav';

const ACCOUNT_HREF = '/panel/cuenta';

const ROW =
  'flex min-h-16 items-center gap-4 rounded-[var(--r-m)] px-3 py-2.5 text-ink hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[background-color,transform] motion-safe:duration-(--t-fast) motion-safe:active:scale-[.98]';

/**
 * "Más" del celular (P3 `#mas`): las secciones que no caben en la barra, en renglones grandes.
 * Mi cuenta va arriba con la foto y el nombre de quien tiene la sesión, como en el menú de computadora.
 * Al final, "Ver mi página" abre la web en otra pestaña y "Cerrar sesión".
 */
export function MoreSheet({
  open,
  onOpenChange,
  items,
  badges,
  pathname,
  person,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: NavItem[];
  badges: Partial<Record<string, number>>;
  pathname: string;
  person: SidePerson;
}) {
  const account = items.find((i) => i.href === ACCOUNT_HREF);
  const rest = items.filter((i) => i.href !== ACCOUNT_HREF);
  const close = () => onOpenChange(false);
  const { signOut, leaving } = useSignOut();

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Más">
      <nav aria-label="Más secciones">
        {account && (
          <Link
            href={account.href}
            onClick={close}
            aria-label={`${person.name}, Mi cuenta`}
            aria-current={isActive(pathname, account.href) ? 'page' : undefined}
            className={cn(ROW, 'mb-3', isActive(pathname, account.href) && 'bg-tint')}
          >
            <PersonAvatar person={person} className="w-12 text-lg" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.0625rem] leading-tight font-medium">{person.name}</span>
              <span className="block text-base text-muted-ink">{person.role ? `${person.role} · Mi cuenta` : 'Mi cuenta'}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-ink" aria-hidden />
          </Link>
        )}
        <ul className="flex flex-col gap-1 rounded-[var(--r-l)] bg-surface p-1.5 shadow-[0_0_0_1px_var(--line)]">
          {rest.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isActive(pathname, item.href);
            const n = badges[item.href];
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={close}
                  aria-current={active ? 'page' : undefined}
                  aria-label={n ? `${item.label}, ${badgeText(item, n)}` : undefined}
                  className={cn(ROW, active && 'bg-tint')}
                >
                  <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-tint">
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[1.0625rem] leading-tight font-medium">{item.label}</span>
                    {item.description && <span className="block text-base text-muted-ink">{item.description}</span>}
                  </span>
                  {n ? <NavBadge n={n} /> : null}
                  <ChevronRight className="size-5 shrink-0 text-muted-ink" aria-hidden />
                </Link>
              </li>
            );
          })}
          <li>
            <a href={SITE_URL} target="_blank" rel="noopener" onClick={close} className={ROW}>
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-tint">
                <Globe className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[1.0625rem] leading-tight font-medium">Ver mi página</span>
                <span className="block text-base text-muted-ink">{SITE_HOST}</span>
              </span>
              <span className="sr-only">(se abre en otra pestaña)</span>
              <ExternalLink className="size-5 shrink-0 text-muted-ink" aria-hidden />
            </a>
          </li>
          <li>
            <button type="button" onClick={signOut} disabled={leaving} className={cn(ROW, 'w-full text-left disabled:opacity-60')}>
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-tint">
                <LogOut className="size-5" />
              </span>
              <span className="min-w-0 flex-1 text-[1.0625rem] leading-tight font-medium">{leaving ? 'Cerrando sesión…' : 'Cerrar sesión'}</span>
            </button>
          </li>
        </ul>
      </nav>
    </Sheet>
  );
}
