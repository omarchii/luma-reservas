'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { MoreSheet } from './more-sheet';
import { NAV_ICONS } from './nav-icons';
import { badgeText, dockItems, isActive } from './nav-items';
import type { SidePerson } from './side-nav';

// Cada lugar mide 54 px de alto (66 menos el borde interior de 6 px): un blanco cómodo para el dedo.
const ITEM =
  'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] rounded-[20px] text-[13px] leading-none font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--dock-on)] motion-safe:transition-[background-color,color,transform] motion-safe:duration-(--t-base) motion-safe:active:scale-[.93]';
const ON = 'bg-[var(--dock-on)] text-[var(--on-dock-on)]';

/**
 * Barra flotante del celular (P3 `.dock`): una pastilla de carbón a 12 px de las orillas, sobre el área segura.
 * Lleva hasta 5 lugares; si no cabe todo, el último es "Más" y abre una hoja con el resto.
 * La sección abierta se ve en marfil. En computadora no aparece: ahí está el menú lateral.
 */
export function Dock({ permissions, badges, person }: { permissions: ReadonlySet<PermissionKey>; badges: Partial<Record<string, number>>; person: SidePerson }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { main, more } = dockItems(permissions);
  const moreActive = more.some((i) => isActive(pathname, i.href));
  // El número de lo que está en "Más" (por ejemplo, avisos sin leer) se ve también en el botón.
  const counted = more.filter((i) => badges[i.href]);
  const moreCount = counted.reduce((sum, i) => sum + (badges[i.href] ?? 0), 0);
  const moreLabel = counted.length === 1 ? `Más, ${badgeText(counted[0], moreCount)}` : moreCount ? `Más, ${moreCount} sin ver` : undefined;

  return (
    <>
      <nav
        aria-label="Secciones"
        className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 flex h-[66px] rounded-[26px] bg-dock p-1.5 text-on-dock shadow-[0_18px_40px_-12px_rgba(0,0,0,.5)] md:hidden"
      >
        <ul className="flex w-full">
          {main.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isActive(pathname, item.href);
            const n = badges[item.href];
            return (
              <li key={item.href} className="flex min-w-0 flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  // Con número, el lector lee "Equipo, 1 por revisar": el texto completo va en el nombre.
                  aria-label={n ? `${item.label}, ${badgeText(item, n)}` : undefined}
                  className={cn(ITEM, active ? ON : 'hover:bg-white/8')}
                >
                  <Icon className="size-[22px]" aria-hidden />
                  <span className="max-w-full truncate px-0.5">{item.label}</span>
                  {n ? <Badge n={n} /> : null}
                </Link>
              </li>
            );
          })}
          {more.length > 0 && (
            <li className="flex min-w-0 flex-1">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={open}
                // Usuarios o Mi cuenta abiertas: "Más" se ve como la sección en la que estás.
                aria-current={moreActive ? 'page' : undefined}
                aria-label={moreLabel}
                onClick={() => setOpen(true)}
                className={cn(ITEM, moreActive ? ON : 'hover:bg-white/8')}
              >
                <Menu className="size-[22px]" aria-hidden />
                <span>Más</span>
                {moreCount ? <Badge n={moreCount} /> : null}
              </button>
            </li>
          )}
        </ul>
      </nav>
      {more.length > 0 && <MoreSheet open={open} onOpenChange={setOpen} items={more} badges={badges} pathname={pathname} person={person} />}
    </>
  );
}

function Badge({ n }: { n: number }) {
  return (
    <span aria-hidden className="absolute top-[5px] left-[calc(50%+6px)] inline-grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--hi)] px-1 text-xs leading-none font-semibold text-[var(--on-hi)] tabular-nums">
      {n > 9 ? '9+' : n}
    </span>
  );
}
