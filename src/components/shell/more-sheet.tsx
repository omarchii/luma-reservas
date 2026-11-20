'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { Sheet } from '@/components/kit/sheet';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { badgeText, isActive, type NavItem } from './nav-items';
import type { SidePerson } from './side-nav';

const ACCOUNT_HREF = '/panel/cuenta';

const ROW =
  'flex min-h-16 items-center gap-4 rounded-[var(--r-m)] px-3 py-2.5 text-ink hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[background-color,transform] motion-safe:duration-(--t-fast) motion-safe:active:scale-[.98]';

/**
 * "Más" del celular (P3 `#mas`): las secciones que no caben en la barra, en renglones grandes.
 * Mi cuenta va arriba con la foto y el nombre de quien tiene la sesión, como en el menú de computadora.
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
  const initial = person.name.trim().charAt(0).toUpperCase();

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
            {person.photoUrl ? (
              <ArchPortrait src={person.photoUrl} alt="" size="sm" />
            ) : (
              <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-tint text-lg font-medium">
                {initial}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px] leading-tight font-medium">{person.name}</span>
              <span className="block text-base text-muted-ink">{person.role ? `${person.role} · Mi cuenta` : 'Mi cuenta'}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-ink" aria-hidden />
          </Link>
        )}
        {rest.length > 0 && (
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
                      <span className="block text-[17px] leading-tight font-medium">{item.label}</span>
                      {item.description && <span className="block text-base text-muted-ink">{item.description}</span>}
                    </span>
                    {n ? (
                      <span aria-hidden className="inline-grid h-6 min-w-6 place-items-center rounded-full bg-[var(--hi)] px-1.5 text-sm leading-none font-semibold text-[var(--on-hi)] tabular-nums">
                        {n > 99 ? '99+' : n}
                      </span>
                    ) : null}
                    <ChevronRight className="size-5 shrink-0 text-muted-ink" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
    </Sheet>
  );
}
