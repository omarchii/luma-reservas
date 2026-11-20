'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { CommandPalette } from './command-palette';
import { NAV_ICONS } from './nav-icons';
import { AVISOS_HREF, isActive, navGroups, type NavItem } from './nav-items';

/** Lo que lee el lector de pantalla después del nombre. No repite el de la campanita ("Avisos, 2 sin leer"). */
function badgeText(item: NavItem, n: number) {
  if (item.href === AVISOS_HREF) return n === 1 ? '1 aviso sin leer' : `${n} avisos sin leer`;
  return `${n} ${item.badgeLabel ?? 'por revisar'}`;
}

export type SidePerson = { name: string; role: string | null; photoUrl: string | null };

/**
 * Menú lateral de computadora (P3 `.side`): sobre el marco, con los destinos en grupos.
 * Lo que la persona no puede abrir no aparece. Abajo, quién tiene la sesión (lleva a Mi cuenta).
 */
export function SideNav({ permissions, badges, person }: { permissions: ReadonlySet<PermissionKey>; badges: Partial<Record<string, number>>; person: SidePerson }) {
  const pathname = usePathname();
  const groups = navGroups(permissions);
  const initial = person.name.trim().charAt(0).toUpperCase();
  return (
    // Un <div>: el punto de referencia para el lector de pantalla ya es el <nav> de adentro.
    <div className="hidden text-ink md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:gap-1.5 md:overflow-y-auto md:px-3.5 md:pt-6.5 md:pb-3.5">
      <Link href="/panel" aria-label="LÜMA, ir a Inicio" className="ml-3 w-fit rounded-md font-heading text-[2rem] leading-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
        LÜMA
      </Link>
      <p className="mt-1 mb-4.5 ml-3 text-[13px] leading-[1.4] font-medium tracking-[.12em] text-muted-ink uppercase">Pilates • Coffee • Nutrition</p>
      {/* Buscar o ir a… (Ctrl K). El menú lateral solo existe en computadora, igual que el buscador. */}
      <CommandPalette />
      <nav aria-label="Menú principal">
        {groups.map((g) => (
          <div key={g.key}>
            <p id={`menu-${g.key}`} className="mx-3 mt-4.5 mb-1.5 text-[13px] leading-[1.2] font-medium tracking-[.16em] text-muted-ink uppercase">
              {g.label}
            </p>
            <ul aria-labelledby={`menu-${g.key}`} className="flex flex-col gap-1.5">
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
                      {n ? (
                        <span aria-hidden className="ml-auto inline-grid h-[22px] min-w-[22px] place-items-center rounded-full bg-[var(--hi)] px-1.5 text-sm leading-none font-semibold text-[var(--on-hi)] tabular-nums">
                          {n > 99 ? '99+' : n}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <span className="flex-1" />
      <Link
        href="/panel/cuenta"
        aria-label={`${person.name}, Mi cuenta`}
        aria-current={pathname === '/panel/cuenta' ? 'page' : undefined}
        className="mt-2 flex items-center gap-3 rounded-b-[18px] border-t border-ink/10 px-3 pt-4 pb-2.5 hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {person.photoUrl ? (
          <ArchPortrait src={person.photoUrl} alt="" size="sm" className="w-10" />
        ) : (
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tint font-medium">
            {initial}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate leading-tight font-medium">{person.name}</span>
          {person.role && <span className="block text-base text-muted-ink">{person.role}</span>}
        </span>
      </Link>
    </div>
  );
}
