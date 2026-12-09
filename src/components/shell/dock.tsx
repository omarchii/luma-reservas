'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { useEsconderAlBajar } from '@/lib/use-esconder-al-bajar';
import { cn } from '@/lib/utils';
import { MoreSheet } from './more-sheet';
import { NAV_ICONS } from './nav-icons';
import { barraDe, parteDe, partesDe } from './nav-items';
import type { SidePerson } from './side-nav';

// Un renglón de la barra (libre-d.css:36-37): 12/500 en letra secundaria; el encendido en arena, carbón 600.
// Responde al toque en 250 ms o menos (DESIGN_RULES §6, «Movimiento»), con la curva única (--e-ui).
const ITEM =
  'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full text-xs leading-none font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[background-color,color,scale] motion-safe:duration-250 motion-safe:ease-(--e-ui) motion-safe:active:scale-[.93]';
const ON = 'bg-arena font-semibold text-ink';
const OFF = 'text-muted-ink hover:text-ink';

/**
 * La barra flotante del celular (bloque 5; spec §4; libre-d.css:34-37,258-261): las partes de `barraDe` (cuatro o menos,
 * todas; si no, tres y «Más»). Se esconde al bajar y vuelve al subir o con el foco. Con `away`, cede su lugar a la barra de guardar.
 *
 * El alto (h-[4.25rem], 68 px) está atado a --bottom-h de globals.css, que deja ese espacio abajo: si cambia uno, cambia
 * el otro (lo comprueba tests/tokens.test.ts).
 */
export function Dock({ permissions, person, away = false }: { permissions: ReadonlySet<PermissionKey>; person: SidePerson; away?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const escondida = useEsconderAlBajar({ activo: !away && !open });
  const { barra, mas } = barraDe(partesDe(permissions));
  const activa = parteDe(pathname);
  const masActiva = mas.some((p) => p.parte === activa);

  return (
    <>
      {/* Se esconde en .36 s (libre-d.css:258-261): lo que se va entero dura lo del dibujo, excepción escrita en
          DESIGN_RULES §6, «Movimiento» (respuesta 1 de las dudas de la 3d). Con el foco adentro vuelve (:260). */}
      <nav
        aria-label="Secciones"
        aria-hidden={away || undefined}
        inert={away}
        className={cn(
          'fixed inset-x-3 bottom-(--dock-b) z-30 flex h-[4.25rem] rounded-full bg-white/86 p-1.5 shadow-[0_0_0_1px_var(--line),0_12px_30px_-14px_rgba(70,48,24,.3)] backdrop-blur-[14px] focus-within:translate-y-0 motion-safe:transition-[translate,opacity] motion-safe:duration-[360ms] motion-safe:ease-(--e-ui) lg:hidden',
          escondida && 'translate-y-[calc(100%+1.75rem)]',
          away && 'pointer-events-none opacity-0',
        )}
      >
        <ul className="flex w-full">
          {barra.map((p) => {
            const Icon = NAV_ICONS[p.icono];
            const active = activa === p.parte;
            return (
              <li key={p.parte} className="flex min-w-0 flex-1">
                <Link href={p.href} aria-current={active ? 'page' : undefined} className={cn(ITEM, active ? ON : OFF)}>
                  <Icon className="size-[1.375rem] shrink-0" strokeWidth={1.8} aria-hidden />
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
                className={cn(ITEM, masActiva ? ON : OFF)}
              >
                <Menu className="size-[1.375rem] shrink-0" strokeWidth={1.8} aria-hidden />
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
