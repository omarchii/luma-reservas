'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { MoreSheet } from './more-sheet';
import { NAV_ICONS } from './nav-icons';
import { barraDe, parteDe, partesDe } from './nav-items';
import type { SidePerson } from './side-nav';

const ITEM =
  'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-[0.1875rem] rounded-[1.25rem] text-[0.8125rem] leading-none font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--dock-on)] motion-safe:transition-[background-color,color,scale] motion-safe:duration-(--t-base) motion-safe:active:scale-[.93]';
const ON = 'bg-[var(--dock-on)] text-[var(--on-dock-on)]';

/**
 * Barra del celular: las partes de `barraDe` (cuatro o menos, todas; si no, tres y «Más»).
 * Con `away`, cede su lugar a la barra de guardar: se desvanece y no se puede tocar ni enfocar.
 */
export function Dock({ permissions, person, away = false }: { permissions: ReadonlySet<PermissionKey>; person: SidePerson; away?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { barra, mas } = barraDe(partesDe(permissions));
  const activa = parteDe(pathname);
  const masActiva = mas.some((p) => p.parte === activa);

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(var(--dock-b)+2rem)] bg-linear-to-t from-background from-45% to-transparent lg:hidden" />
      <nav
        aria-label="Secciones"
        aria-hidden={away || undefined}
        inert={away}
        className={cn(
          'fixed inset-x-3 bottom-(--dock-b) z-30 flex h-[4.125rem] rounded-[1.625rem] bg-dock p-1.5 text-on-dock shadow-[0_18px_40px_-12px_rgba(0,0,0,.5)] motion-safe:transition-opacity motion-safe:duration-(--t-base) lg:hidden',
          away && 'pointer-events-none opacity-0',
        )}
      >
        <ul className="flex w-full">
          {barra.map((p) => {
            const Icon = NAV_ICONS[p.icono];
            const active = activa === p.parte;
            return (
              <li key={p.parte} className="flex min-w-0 flex-1">
                <Link href={p.href} aria-current={active ? 'page' : undefined} className={cn(ITEM, active ? ON : 'hover:bg-white/8')}>
                  <Icon className="size-[1.375rem] shrink-0" aria-hidden />
                  <span className="max-w-full px-0.5 text-center break-words">{p.etiqueta}</span>
                </Link>
              </li>
            );
          })}
          {mas.length > 0 && (
            <li className="flex min-w-0 flex-1">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-current={masActiva ? 'true' : undefined}
                onClick={() => setOpen(true)}
                className={cn(ITEM, masActiva ? ON : 'hover:bg-white/8')}
              >
                <Menu className="size-[1.375rem] shrink-0" aria-hidden />
                <span>Más</span>
              </button>
            </li>
          )}
        </ul>
      </nav>
      {mas.length > 0 && <MoreSheet open={open} onOpenChange={setOpen} items={mas} pathname={pathname} person={person} />}
    </>
  );
}
