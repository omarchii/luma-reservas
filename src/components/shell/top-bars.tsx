'use client';

import Link from 'next/link';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { PublishPill } from '@/components/publish/publish-header';
import { BackLink, Breadcrumbs } from './breadcrumbs';
import { CommandPalette } from './command-palette';
import { NotificationBell } from './notification-bell';

/**
 * Arriba de la hoja en computadora (P3 `.top`): las migas (solo en páginas hijas), el buscador al centro y, a la
 * derecha, la pastilla de Publicar y la campanita. Si la pastilla crece, se recorren las migas, no el buscador. El buscador se monta solo aquí: su atajo (Ctrl K / ⌘ K) vale en todo el panel, una vez.
 */
export function DesktopTopBar({ unreadCount, permissions }: { unreadCount: number; permissions: ReadonlySet<PermissionKey> }) {
  return (
    // Con nombre, para que el lector de pantalla la encuentre (un <header> sería otro "banner" junto al del celular).
    <div role="region" aria-label="Barra de arriba" className="hidden min-h-[4.25rem] grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)] items-center gap-2.5 px-5 py-2.5 lg:grid">
      <div className="min-w-0 pl-5">
        <Breadcrumbs />
      </div>
      <CommandPalette permissions={permissions} />
      <div className="flex items-center gap-2.5 justify-self-end">
        <PublishPill variant="desktop" />
        <NotificationBell count={unreadCount} />
      </div>
    </div>
  );
}

/** Celular: la marca (o "‹ Equipo" en una página hija), la pastilla de Publicar y la campanita. Mi cuenta está en la barra o en "Más". */
export function PhoneHeader({ unreadCount }: { unreadCount: number }) {
  return (
    <header className="flex min-h-15 items-center gap-2 border-b border-border bg-background py-2 pr-3 pl-5 lg:hidden">
      <div className="flex min-w-0 flex-1 items-center">
        <BackLink
          fallback={
            // La marca no crece con la letra grande (no es texto para leer): así caben Publicar y la campanita a 360 px.
            <Link href="/panel" aria-label="LÜMA, ir a Inicio" className="inline-flex min-h-11 items-center rounded-md font-heading text-[26px] leading-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
              LÜMA
            </Link>
          }
        />
      </div>
      <PublishPill variant="phone" />
      <NotificationBell count={unreadCount} />
    </header>
  );
}
