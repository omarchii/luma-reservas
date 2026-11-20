'use client';

import { Send } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { stopViewAsAction } from '@/app/panel/ver-como/actions';
import { PublishFloat, useFloatCard } from '@/components/publish/publish-float';
import { PublishHeader } from '@/components/publish/publish-header';
import { usePublish } from '@/components/publish/publish-provider';
import { Spinner } from '@/components/publish/spinner';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { BackLink, Breadcrumbs, CrumbsProvider, crumbsFor } from './breadcrumbs';
import { Dock } from './dock';
import { NotificationBell } from './notification-bell';
import { useUnreadCount, type UnreadStamp } from './use-unread-count';
import { AVISOS_HREF } from './nav-items';
import { SideNav, type SidePerson } from './side-nav';

const PUBLISH_HREF = '/panel/publicar';

/**
 * Celular, provisional hasta la pastilla de Publicar (tarea 8): el enlace a Publicar va arriba, junto a la campanita,
 * con el número de cambios sin publicar o el círculo girando mientras se publica.
 */
function PhonePublish({ pathname }: { pathname: string }) {
  const { view } = usePublish();
  const count = view.count || undefined;
  const busy = !!view.running;
  const here = pathname === PUBLISH_HREF;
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
      {count ? (
        <span aria-hidden className="inline-grid h-6 min-w-6 place-items-center rounded-full bg-[var(--hi)] px-1.5 text-sm leading-none font-semibold text-[var(--on-hi)] tabular-nums">
          {count}
        </span>
      ) : null}
    </Link>
  );
}

export function Shell({
  member,
  badges,
  unread,
  viewAs,
  children,
}: {
  member: { name: string; permissions: PermissionKey[] } & Omit<SidePerson, 'name'>;
  /** Avisos sin leer según el servidor y cuándo se calculó; el armazón lo mantiene al día. */
  unread: UnreadStamp;
  /** Número junto a un destino del menú, por ejemplo solicitudes por revisar en Equipo. */
  badges?: Partial<Record<string, number>>;
  /** "Ver como": a quién se ve, o que terminó solo (venció o ya no vale) y hay que volver a la cuenta propia. */
  viewAs: { name: string } | { ended: true } | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const perms = new Set(member.permissions);
  const { count: unreadCount, message: unreadMessage } = useUnreadCount(unread);
  const navBadges = { ...badges, [AVISOS_HREF]: unreadCount || undefined };
  const person = { name: member.name, role: member.role, photoUrl: member.photoUrl };
  // La tarjeta flotante del teléfono mide hasta ~165 px sobre la barra: el contenido deja ese espacio abajo.
  const floating = useFloatCard() !== null;

  return (
    <CrumbsProvider>
      {/* En computadora todo va sobre el marco: el menú a la izquierda y el contenido en una hoja redondeada. */}
      <div className="min-h-dvh bg-background md:grid md:grid-cols-[248px_minmax(0,1fr)] md:bg-frame">
        <a
          href="#contenido"
          className="sr-only z-50 rounded-full bg-ink px-5 py-3 font-medium text-background focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Saltar al contenido
        </a>
        <p aria-live="polite" className="sr-only">
          {unreadMessage}
        </p>
        <SideNav permissions={perms} badges={navBadges} person={person} />

        <div className="flex min-h-dvh min-w-0 flex-col md:my-3 md:mr-3 md:min-h-[calc(100dvh-1.5rem)] md:rounded-[var(--r-xl)] md:bg-surface md:shadow-[var(--shadow)]">
          {viewAs && (
            <div role="region" aria-label="Ver como" className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-foreground px-4 py-3 text-background md:rounded-t-[var(--r-xl)] md:px-10">
              {'name' in viewAs ? (
                <p>
                  Estás viendo el sistema como <strong className="font-medium">{viewAs.name}</strong>. En este modo no se guarda nada.
                </p>
              ) : (
                <p>&quot;Ver como&quot; terminó. Toca «Volver a mi cuenta» para seguir.</p>
              )}
              <form action={stopViewAsAction}>
                <button type="submit" className="min-h-12 rounded-full bg-background px-5 font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-background">
                  Volver a mi cuenta
                </button>
              </form>
            </div>
          )}
          {/* Arriba de la hoja en computadora: las migas (solo en páginas hijas), cómo está tu página y la campanita. */}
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
          {/* Celular: la marca (o "‹ Equipo" en una página hija), Publicar y la campanita. Mi cuenta está en la barra o en "Más". */}
          <header className="flex min-h-15 items-center gap-2 border-b border-border bg-background py-2 pr-3 pl-5 md:hidden">
            <div className="flex min-w-0 flex-1 items-center">
              {crumbsFor(pathname, null).length > 0 ? (
                <BackLink />
              ) : (
                <Link href="/panel" aria-label="LÜMA, ir a Inicio" className="inline-flex min-h-11 items-center rounded-md font-heading text-[1.625rem] leading-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
                  LÜMA
                </Link>
              )}
            </div>
            {perms.has('web.publicar') && <PhonePublish pathname={pathname} />}
            <NotificationBell count={unreadCount} />
          </header>

          <main id="contenido" tabIndex={-1} className={cn('flex-1 px-4 pt-6 outline-none md:px-10 md:pb-10 md:pt-10', floating ? 'pb-[calc(18rem+env(safe-area-inset-bottom))]' : 'pb-[calc(7rem+env(safe-area-inset-bottom))]')}>
            {children}
          </main>
          <PublishFloat />

          <Dock permissions={perms} badges={navBadges} person={person} />
        </div>
      </div>
    </CrumbsProvider>
  );
}
