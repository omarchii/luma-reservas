'use client';

import Link from 'next/link';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { PublishPill, PublishReview } from '@/components/publish/publish-header';
import { BackLink } from './breadcrumbs';
import { CommandPalette } from './command-palette';
import { NotificationBell } from './notification-bell';

/**
 * Arriba del contenido en computadora (D-46; p5-v2.css:6,80-84): el buscador al centro y, a la derecha, la campana,
 * a 24 px del borde de arriba y a 40 del derecho (p3-linea.css:9). Sin la pastilla de Publicar (respuesta 4): a Publicar
 * se llega por Ajustes, el «Listo» y el Inicio; aquí solo se monta su panel lateral. «Dónde estás» ya no va aquí: va
 * sobre el título (Shell). El buscador se monta solo aquí: su atajo (Ctrl K / ⌘ K) vale en todo el panel, una vez.
 */
export function DesktopTopBar({ unreadCount, permissions }: { unreadCount: number; permissions: ReadonlySet<PermissionKey> }) {
  return (
    // Con nombre, para que el lector de pantalla la encuentre (un <header> sería otro "banner" junto al del celular).
    <div role="region" aria-label="Barra de arriba" className="mx-10 mt-6 hidden h-[2.875rem] grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)] items-center gap-3 lg:grid">
      <span aria-hidden />
      <CommandPalette permissions={permissions} />
      <div className="flex items-center gap-2.5 justify-self-end">
        <NotificationBell count={unreadCount} />
      </div>
      <PublishReview />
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
