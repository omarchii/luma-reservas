'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { MoreSheet } from './more-sheet';
import { NavBadge } from './nav-badge';
import { NAV_ICONS } from './nav-icons';
import { badgeText, dockItems, isActive } from './nav-items';
import type { SidePerson } from './side-nav';

// Todo en rem: con la letra grande (Mi cuenta) la barra crece junto con el texto.
// Cada lugar mide 3.375rem de alto (54 px con la letra normal): un blanco cómodo para el dedo.
const ITEM =
  'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-[0.1875rem] rounded-[1.25rem] text-[0.8125rem] leading-none font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--dock-on)] motion-safe:transition-[background-color,color,transform] motion-safe:duration-(--t-base) motion-safe:active:scale-[.93]';
const ON = 'bg-[var(--dock-on)] text-[var(--on-dock-on)]';
const BADGE = 'absolute top-[0.3125rem] left-[calc(50%+0.375rem)]';

/**
 * Barra flotante del celular (P3 `.dock`): una pastilla de carbón a 12 px de las orillas, sobre el área segura.
 * Lleva hasta 4 secciones y "Más", que abre una hoja con Mi cuenta, lo que no cupo y "Ver mi página".
 * La sección abierta se ve en marfil. En computadora no aparece: ahí está el menú lateral.
 * Con `away`, cede su lugar a la barra de guardar: se desvanece y no se puede tocar ni enfocar.
 */
export function Dock({ permissions, badges, person, away = false }: { permissions: ReadonlySet<PermissionKey>; badges: Partial<Record<string, number>>; person: SidePerson; away?: boolean }) {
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
      {/* Debajo de la barra, el fondo del panel se desvanece hacia arriba: lo que pasa por detrás no se asoma por abajo. */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(var(--dock-b)+2rem)] bg-linear-to-t from-background from-45% to-transparent lg:hidden" />
      <nav
        aria-label="Secciones"
        aria-hidden={away || undefined}
        inert={away}
        // Alto (4.125rem) más --dock-b es el --bottom-h del armazón (globals.css). Si cambia el alto, cambiar los dos.
        className={cn(
          'fixed inset-x-3 bottom-(--dock-b) z-30 flex h-[4.125rem] rounded-[1.625rem] bg-dock p-1.5 text-on-dock shadow-[0_18px_40px_-12px_rgba(0,0,0,.5)] motion-safe:transition-opacity motion-safe:duration-(--t-base) lg:hidden',
          away && 'pointer-events-none opacity-0',
        )}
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
                  <Icon className="size-[1.375rem] shrink-0" aria-hidden />
                  <span className="max-w-full px-0.5 text-center break-words">{item.label}</span>
                  {n ? <NavBadge n={n} max={9} size="sm" className={BADGE} /> : null}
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
                // Usuarios o Mi cuenta abiertas: "Más" se ve como la sección en la que estás. Es un botón, no la página.
                aria-current={moreActive ? 'true' : undefined}
                aria-label={moreLabel}
                onClick={() => setOpen(true)}
                className={cn(ITEM, moreActive ? ON : 'hover:bg-white/8')}
              >
                <Menu className="size-[1.375rem] shrink-0" aria-hidden />
                <span>Más</span>
                {moreCount ? <NavBadge n={moreCount} max={9} size="sm" className={BADGE} /> : null}
              </button>
            </li>
          )}
        </ul>
      </nav>
      {more.length > 0 && <MoreSheet open={open} onOpenChange={setOpen} items={more} badges={badges} pathname={pathname} person={person} />}
    </>
  );
}
