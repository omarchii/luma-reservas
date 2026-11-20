'use client';

import { Send } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PublishHeader } from '@/components/publish/publish-header';
import { usePublish } from '@/components/publish/publish-provider';
import { Spinner } from '@/components/publish/spinner';
import { cn } from '@/lib/utils';
import { BackLink, Breadcrumbs } from './breadcrumbs';
import { NavBadge } from './nav-badge';
import { NotificationBell } from './notification-bell';

const PUBLISH_HREF = '/panel/publicar';

/** Arriba de la hoja en computadora: las migas (solo en páginas hijas), cómo está tu página y la campanita. */
export function DesktopTopBar({ unreadCount }: { unreadCount: number }) {
  return (
    <>
      <div className="hidden md:block">
        <Breadcrumbs />
      </div>
      {/* Provisional: lo reemplaza la tarea 8 (la pastilla de Publicar). */}
      <div className="hidden items-center border-b border-border pr-5 md:flex [&>div>header]:border-b-0 [&>div>header]:bg-transparent">
        <div className="min-w-0 flex-1">
          <PublishHeader />
        </div>
        <NotificationBell count={unreadCount} />
      </div>
    </>
  );
}

/** Celular: la marca (o "‹ Equipo" en una página hija), Publicar y la campanita. Mi cuenta está en la barra o en "Más". */
export function PhoneHeader({ unreadCount, canPublish }: { unreadCount: number; canPublish: boolean }) {
  return (
    <header className="flex min-h-15 items-center gap-2 border-b border-border bg-background py-2 pr-3 pl-5 md:hidden">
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
      {canPublish && <PhonePublish />}
      <NotificationBell count={unreadCount} />
    </header>
  );
}

/**
 * Celular, provisional hasta la pastilla de Publicar (tarea 8): el enlace a Publicar va arriba, junto a la campanita,
 * con el número de cambios sin publicar o el círculo girando mientras se publica.
 */
function PhonePublish() {
  const { view } = usePublish();
  const here = usePathname() === PUBLISH_HREF;
  const count = view.count || undefined;
  const busy = !!view.running;
  return (
    <Link
      href={PUBLISH_HREF}
      aria-current={here ? 'page' : undefined}
      // Con número, el lector lee "Publicar, 3 sin publicar"; mientras corre, "Publicando".
      aria-label={count ? `${busy ? 'Publicando' : 'Publicar'}, ${count} sin publicar` : busy ? 'Publicando' : undefined}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-surface pr-4 pl-3 font-medium shadow-[0_0_0_1px_var(--line)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:active:scale-[.97]',
        here && 'bg-tint',
      )}
    >
      {busy ? <Spinner className="size-5 border-2" /> : <Send className="size-5" aria-hidden />}
      <span>Publicar</span>
      {count ? <NavBadge n={count} /> : null}
    </Link>
  );
}
