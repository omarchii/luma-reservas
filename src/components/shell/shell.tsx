'use client';

import { Eye } from 'lucide-react';
import { useMemo } from 'react';
import { stopViewAsAction } from '@/app/panel/ver-como/actions';
import { SaveBar, SaveBarGuard } from '@/components/kit/save-bar';
import { PublishFloat, useFloatCard } from '@/components/publish/publish-float';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { CrumbsProvider } from './breadcrumbs';
import { AVISOS_HREF } from './nav-items';
import { PhoneBottom } from './phone-bottom';
import { SaveBarProvider, useSaveBarSlot } from './save-bar-context';
import { SideNav, type SidePerson } from './side-nav';
import { DesktopTopBar, PhoneHeader } from './top-bars';
import { useUnreadCount, type UnreadStamp } from './use-unread-count';

export function Shell(props: React.ComponentProps<typeof ShellFrame>) {
  return (
    <SaveBarProvider>
      <ShellFrame {...props} />
    </SaveBarProvider>
  );
}

function ShellFrame({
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
  // Estable mientras no cambien los permisos: el buscador arma su lista con esto.
  const permsKey = member.permissions.join();
  const perms = useMemo(() => new Set(permsKey.split(',').filter(Boolean) as PermissionKey[]), [permsKey]);
  const { count: unreadCount, message: unreadMessage } = useUnreadCount(unread);
  const navBadges = { ...badges, [AVISOS_HREF]: unreadCount || undefined };
  const person = { name: member.name, role: member.role, photoUrl: member.photoUrl };
  // Con la tarjeta flotante del teléfono, el contenido y los avisos dejan también su espacio (--float-h).
  const floating = useFloatCard() !== null;
  // Con cambios sin guardar, en computadora el final de la pantalla deja lugar a la barra de guardar.
  const dirty = !!useSaveBarSlot().state?.dirty;

  return (
    <CrumbsProvider>
      {/* En computadora todo va sobre el marco: el menú a la izquierda y el contenido en una hoja redondeada. */}
      {/* data-shell y data-float fijan --bottom-h y --float-h (globals.css): el espacio que se deja abajo en el celular. */}
      <div data-shell="" data-float={floating ? '' : undefined} className="min-h-dvh bg-background lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:bg-frame">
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

        <div className="flex min-h-dvh min-w-0 flex-col lg:my-3 lg:mr-3 lg:min-h-[calc(100dvh-1.5rem)] lg:rounded-[var(--r-xl)] lg:bg-surface lg:shadow-[var(--shadow)]">
          {viewAs && (
            <div role="region" aria-label="Ver como" className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-foreground px-4 py-3 text-background lg:rounded-t-[var(--r-xl)] lg:px-10">
              {'name' in viewAs ? (
                <p className="flex items-start gap-2.5">
                  <Eye className="mt-1 size-5 shrink-0" aria-hidden />
                  <span>
                    <strong className="font-semibold">Estás viendo el panel como {viewAs.name}.</strong> Solo puedes mirar; nada de lo que toques se guarda.
                  </span>
                </p>
              ) : (
                <p>&quot;Ver como&quot; terminó. Toca «Salir de esta vista» para seguir.</p>
              )}
              <form action={stopViewAsAction}>
                <button type="submit" className="min-h-12 rounded-full bg-background px-5 font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-background">
                  Salir de esta vista
                </button>
              </form>
            </div>
          )}
          <DesktopTopBar unreadCount={unreadCount} permissions={perms} />
          <PhoneHeader unreadCount={unreadCount} />

          <main id="contenido" tabIndex={-1} className={cn('flex-1 px-4 pt-6 outline-none lg:px-10 lg:pb-10 lg:pt-10', dirty && 'lg:pb-32', floating ? 'pb-[calc(var(--bottom-h)+var(--float-h)+2rem)]' : 'pb-[calc(var(--bottom-h)+2rem)]')}>
            {children}
          </main>
          <PublishFloat />
          <SaveBar />
          <SaveBarGuard />

          <PhoneBottom permissions={perms} badges={navBadges} person={person} />
        </div>
      </div>
    </CrumbsProvider>
  );
}
