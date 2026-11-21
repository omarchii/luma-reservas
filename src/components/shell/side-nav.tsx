'use client';

import { Menu } from '@base-ui/react/menu';
import { ChevronsUpDown, ExternalLink, Globe, LogOut, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { useSignOut } from '@/lib/hooks/use-sign-out';
import { SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { NavBadge } from './nav-badge';
import { badgeText, isActive, navGroups } from './nav-items';
import { PersonAvatar } from './person-avatar';

const MENU_ITEM =
  'flex min-h-11 cursor-default items-center gap-3 rounded-[var(--r-m)] px-3 font-medium outline-none select-none data-[highlighted]:bg-ink/6 data-[disabled]:opacity-60';

export type SidePerson = { name: string; role: string | null; photoUrl: string | null };

/**
 * Menú lateral de computadora (P3 `.side`): sobre el marco, con los destinos en grupos.
 * Aparece desde 1024 px (lg); por debajo, el armazón del celular. Lo que la persona no puede abrir no aparece.
 * Abajo, el enlace a la página (en otra pestaña) y quién tiene la sesión: al tocarlo se elige Mi cuenta o Cerrar sesión.
 */
export function SideNav({ permissions, badges, person }: { permissions: ReadonlySet<PermissionKey>; badges: Partial<Record<string, number>>; person: SidePerson }) {
  const pathname = usePathname();
  const groups = navGroups(permissions);
  const { signOut, leaving } = useSignOut();
  return (
    // Un <div>: el punto de referencia para el lector de pantalla ya es el <nav> de adentro.
    <div className="hidden text-ink lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-1.5 lg:overflow-y-auto lg:px-3.5 lg:pt-6.5 lg:pb-3.5">
      <Link href="/panel" aria-label="LÜMA, ir a Inicio" className="ml-3 w-fit rounded-md font-heading text-[2rem] leading-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
        LÜMA
      </Link>
      <p className="mt-1 mb-4.5 ml-3 text-[13px] leading-[1.4] font-medium tracking-[.12em] text-muted-ink uppercase">Panel del equipo</p>
      <nav aria-label="Menú principal">
        {groups.map((g) => (
          <div key={g.key}>
            {g.label && (
              <p id={`menu-${g.key}`} className="mx-3 mt-4.5 mb-1.5 text-[13px] leading-[1.2] font-medium tracking-[.16em] text-muted-ink uppercase">
                {g.label}
              </p>
            )}
            <ul aria-labelledby={g.label ? `menu-${g.key}` : undefined} className="flex flex-col gap-1.5">
              {g.items.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                const active = isActive(pathname, item.href);
                const n = badges[item.href];
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      // Con número, el lector lee "Equipo, 1 por revisar": el texto completo va en el nombre.
                      aria-label={n ? `${item.label}, ${badgeText(item, n)}` : undefined}
                      className={cn(
                        'flex min-h-11 items-center gap-3 rounded-[var(--r-m)] px-3 font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[background-color,transform] motion-safe:duration-[var(--t-fast)] motion-safe:active:scale-[.98]',
                        active ? 'bg-surface shadow-[0_1px_2px_rgba(0,0,0,.08)]' : 'hover:bg-ink/6',
                      )}
                    >
                      <Icon className="size-5 shrink-0" aria-hidden />
                      <span>{item.label}</span>
                      {n ? <NavBadge n={n} className="ml-auto" /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <span className="flex-1" />
      <a
        href={SITE_URL}
        target="_blank"
        rel="noopener"
        className="flex min-h-11 items-center gap-3 rounded-[var(--r-m)] px-3 font-medium text-ink hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <Globe className="size-5 shrink-0" aria-hidden />
        <span>Ver mi página</span>
        <ExternalLink className="ml-auto size-4 shrink-0 text-muted-ink" aria-hidden />
        <span className="sr-only">(se abre en otra pestaña)</span>
      </a>
      <Menu.Root>
        <Menu.Trigger
          aria-label={`${person.name}, tu cuenta`}
          className={cn(
            'mt-2 flex w-full items-center gap-3 rounded-b-[18px] border-t border-ink/10 px-3 pt-4 pb-2.5 text-left hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink data-[popup-open]:bg-ink/6',
            pathname === '/panel/cuenta' && 'bg-ink/6',
          )}
        >
          <PersonAvatar person={person} className="w-10" />
          <span className="min-w-0 flex-1">
            <span className="block truncate leading-tight font-medium">{person.name}</span>
            {person.role && <span className="block text-base text-muted-ink">{person.role}</span>}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-ink" aria-hidden />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="top" align="start" sideOffset={8} className="z-50 outline-none">
            <Menu.Popup className="min-w-[var(--anchor-width)] rounded-[var(--r-l)] bg-surface p-1.5 text-ink shadow-[0_0_0_1px_var(--line),0_12px_32px_-12px_rgb(0_0_0/.25)] outline-none motion-safe:transition-[opacity,transform] motion-safe:duration-(--t-fast) data-[ending-style]:opacity-0 data-[starting-style]:translate-y-1 data-[starting-style]:opacity-0">
              <Menu.LinkItem
                render={<Link href="/panel/cuenta" />}
                closeOnClick
                aria-current={pathname === '/panel/cuenta' ? 'page' : undefined}
                className={MENU_ITEM}
              >
                <UserRound className="size-5 shrink-0" aria-hidden />
                Mi cuenta
              </Menu.LinkItem>
              <Menu.Item onClick={signOut} disabled={leaving} className={MENU_ITEM}>
                <LogOut className="size-5 shrink-0" aria-hidden />
                {leaving ? 'Cerrando sesión…' : 'Cerrar sesión'}
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}
