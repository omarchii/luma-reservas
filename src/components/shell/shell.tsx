'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { stopViewAsAction } from '@/app/panel/ver-como/actions';
import { PublishFloat, useFloatCard } from '@/components/publish/publish-float';
import { PublishHeader } from '@/components/publish/publish-header';
import { usePublish } from '@/components/publish/publish-provider';
import { Spinner } from '@/components/publish/spinner';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { Breadcrumbs, CrumbsProvider } from './breadcrumbs';
import { NAV_ICONS } from './nav-icons';
import { NotificationBell } from './notification-bell';
import { useUnreadCount, type UnreadStamp } from './use-unread-count';
import { AVISOS_HREF, isActive, mobileBarItems, type NavItem } from './nav-items';
import { SideNav, type SidePerson } from './side-nav';

/** Un destino de la barra del teléfono (la cambia la tarea del dock). */
function NavEntry({ item, pathname, badge, busy }: { item: NavItem; pathname: string; badge?: number; busy?: boolean }) {
  const Icon = NAV_ICONS[item.icon];
  // Cinco destinos a 320 px: 64 px cada uno. La palabra no se corta ni se sale de su lugar.
  const base = 'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[0.8125rem] leading-tight tracking-tight';
  const active = isActive(pathname, item.href);
  const name = busy ? 'Publicando' : item.label;
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      // Con número, el lector lee "Publicar, 3 sin publicar": el texto completo va en el nombre, sin espacios de más.
      // "Publicando" no cabe a 320 px: se ve "Publicar" con el círculo girando y el lector oye "Publicando".
      aria-label={badge ? `${name}, ${badge} ${item.badgeLabel ?? 'por revisar'}` : busy ? name : undefined}
      className={cn(base, active ? 'bg-secondary font-medium text-foreground' : 'text-muted-foreground hover:bg-muted')}
    >
      {/* El número va pegado al icono; el lector de pantalla lo lee después del nombre. */}
      <span className="relative">
        {busy ? <Spinner className="size-5 border-2" /> : <Icon className="size-5" aria-hidden />}
        {badge ? (
          <span aria-hidden className="absolute -right-3 -top-2 min-w-6 rounded-full bg-primary px-1.5 text-center text-sm font-medium leading-6 text-primary-foreground">
            {badge}
          </span>
        ) : null}
      </span>
      <span>{item.label}</span>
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
  const initial = member.name.trim().charAt(0).toUpperCase();
  const onAccount = pathname === '/panel/cuenta';
  const { count: unreadCount, message: unreadMessage } = useUnreadCount(unread);
  const publish = usePublish();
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
        <SideNav
          permissions={perms}
          badges={{ ...badges, [AVISOS_HREF]: unreadCount || undefined }}
          person={{ name: member.name, role: member.role, photoUrl: member.photoUrl }}
        />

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
          <header className="flex items-center justify-between border-b border-border bg-card px-4 py-3 md:hidden">
            <p className="font-heading text-xl">LÜMA</p>
            <div className="flex items-center gap-2">
              <NotificationBell count={unreadCount} />
              <Link
                href="/panel/cuenta"
                aria-current={onAccount ? 'page' : undefined}
                className={cn('flex min-h-12 items-center gap-2 rounded-full border border-border bg-background pl-1 pr-4 text-base', onAccount && 'ring-2 ring-ring')}
              >
                <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">{initial}</span>
                Mi cuenta
              </Link>
            </div>
          </header>

          <main id="contenido" tabIndex={-1} className={cn('flex-1 px-4 pt-6 outline-none md:px-10 md:pb-10 md:pt-10', floating ? 'pb-[calc(18rem+env(safe-area-inset-bottom))]' : 'pb-28')}>
            {children}
          </main>
          <PublishFloat />

          <nav aria-label="Menú inferior" className="fixed inset-x-0 bottom-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
            <ul className="flex">
              {mobileBarItems(perms).map((item) => (
                <li key={item.href} className="flex min-w-0 flex-1">
                  <NavEntry
                    item={item}
                    pathname={pathname}
                    badge={item.href === '/panel/publicar' ? publish.view.count || undefined : badges?.[item.href]}
                    busy={item.href === '/panel/publicar' && !!publish.view.running}
                  />
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </CrumbsProvider>
  );
}
