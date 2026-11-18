'use client';

import { Lock } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { stopViewAsAction } from '@/app/panel/ver-como/actions';
import { PublishFloat, useFloatCard } from '@/components/publish/publish-float';
import { PublishHeader } from '@/components/publish/publish-header';
import { usePublish } from '@/components/publish/publish-provider';
import { Spinner } from '@/components/publish/spinner';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { NotificationBell } from './notification-bell';
import { useUnreadCount, type UnreadStamp } from './use-unread-count';
import { isAllowed, mobileBarItems, visibleItems, type NavItem } from './nav-items';


function isActive(pathname: string, href: string) {
  return pathname === href || (href !== '/panel' && pathname.startsWith(href + '/'));
}

function NavEntry({ item, allowed, pathname, compact, badge, busy }: { item: NavItem; allowed: boolean; pathname: string; compact?: boolean; badge?: number; busy?: boolean }) {
  const Icon = NAV_ICONS[item.icon];
  const base = compact
    ? // Cinco destinos a 320 px: 64 px cada uno. La palabra no se corta ni se sale de su lugar.
      'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[0.8125rem] leading-tight tracking-tight'
    : 'flex min-h-12 items-center gap-3 rounded-xl px-4 text-base';
  if (!allowed) {
    // Sin acceso: se ve, con el motivo escrito (no depende de tooltip) y se lee como "Usuarios, sin acceso".
    return (
      <div className={cn(base, 'cursor-not-allowed py-1 text-muted-foreground')}>
        <Icon className="size-5 shrink-0" aria-hidden />
        <span className={cn('flex flex-col', compact && 'items-center text-center')}>
          <span>
            {item.label}
            <span className="sr-only">, sin acceso</span>
          </span>
          <span aria-hidden className={cn('leading-tight', 'text-sm')}>
            Pídele acceso a una dueña
          </span>
        </span>
        {!compact && <Lock className="ml-auto size-4 shrink-0" aria-hidden />}
      </div>
    );
  }
  const active = isActive(pathname, item.href);
  const name = busy ? 'Publicando' : item.label;
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      // Con número, el lector lee "Publicar, 3 sin publicar": el texto completo va en el nombre, sin espacios de más.
      // En la barra del teléfono "Publicando" no cabe a 320 px: se ve "Publicar" con el círculo girando y el lector oye "Publicando".
      aria-label={badge ? `${name}, ${badge} ${item.badgeLabel ?? 'por revisar'}` : compact && busy ? name : undefined}
      className={cn(base, active ? 'bg-secondary font-medium text-foreground' : 'text-muted-foreground hover:bg-muted')}
    >
      {compact ? (
        // En el teléfono el número va pegado al icono; el lector de pantalla lo lee después del nombre.
        <span className="relative">
          {busy ? <Spinner className="size-5 border-2" /> : <Icon className="size-5" aria-hidden />}
          {badge ? (
            <span aria-hidden className="absolute -right-3 -top-2 min-w-6 rounded-full bg-primary px-1.5 text-center text-sm font-medium leading-6 text-primary-foreground">
              {badge}
            </span>
          ) : null}
        </span>
      ) : (
        <Icon className="size-5" aria-hidden />
      )}
      <span>{compact ? item.label : name}</span>
      {badge && !compact ? (
        <span aria-hidden className="ml-auto rounded-full bg-primary px-2 text-sm font-medium leading-6 text-primary-foreground">
          {badge}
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
  member: { name: string; permissions: PermissionKey[] };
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
  const items = visibleItems(perms);
  const initial = member.name.trim().charAt(0).toUpperCase();
  const onAccount = pathname === '/panel/cuenta';
  const { count: unreadCount, message: unreadMessage } = useUnreadCount(unread);
  const publish = usePublish();
  // La tarjeta flotante del teléfono mide hasta ~165 px sobre la barra: el contenido deja ese espacio abajo.
  const floating = useFloatCard() !== null;

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[16rem_1fr]">
      <p aria-live="polite" className="sr-only">
        {unreadMessage}
      </p>
      <aside className="hidden border-r border-border bg-card md:flex md:min-h-dvh md:flex-col md:gap-2 md:p-5">
        <div className="mb-6 flex items-center justify-between pl-4">
          <p className="font-heading text-2xl">LÜMA</p>
          <NotificationBell count={unreadCount} />
        </div>
        <nav aria-label="Menú principal">
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.href}>
                <NavEntry item={item} allowed={isAllowed(item, perms)} pathname={pathname} badge={badges?.[item.href]} />
              </li>
            ))}
          </ul>
        </nav>
        <Link
          href="/panel/cuenta"
          aria-current={onAccount ? 'page' : undefined}
          className={cn('mt-auto flex min-h-12 items-center gap-3 rounded-xl px-4 hover:bg-muted', onAccount && 'bg-secondary font-medium')}
        >
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">{initial}</span>
          <span className="truncate">{member.name}</span>
        </Link>
      </aside>

      <div className="flex min-h-dvh flex-col">
        {viewAs && (
          <div role="region" aria-label="Ver como" className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-foreground px-4 py-3 text-background md:px-10">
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
        <div className="hidden md:block">
          <PublishHeader />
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

        <main className={cn('flex-1 px-4 pt-6 md:px-10 md:pb-10 md:pt-10', floating ? 'pb-[calc(18rem+env(safe-area-inset-bottom))]' : 'pb-28')}>{children}</main>
        <PublishFloat />

        <nav aria-label="Menú inferior" className="fixed inset-x-0 bottom-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
          <ul className="flex">
            {mobileBarItems(perms).map((item) => (
              <li key={item.href} className="flex min-w-0 flex-1">
                <NavEntry
                  item={item}
                  allowed
                  pathname={pathname}
                  compact
                  badge={item.href === '/panel/publicar' ? publish.view.count || undefined : badges?.[item.href]}
                  busy={item.href === '/panel/publicar' && !!publish.view.running}
                />
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
