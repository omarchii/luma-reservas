import { Bell, Check } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { EmptyState } from '@/components/kit/empty-state';
import { PageHead } from '@/components/kit/page-head';
import { Button, buttonVariants } from '@/components/ui/button';
import { db } from '@/db';
import { groupByDay, timeLabel } from '@/lib/notifications/group';
import { notificationAction } from '@/lib/notifications/action-label';
import { countUnread, listNotifications, type NotificationView } from '@/lib/notifications/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { requirePanelSession } from '@/lib/session';
import { cn } from '@/lib/utils';
import { openNotificationAction } from './actions';
import { FilterChips } from './filter-chips';
import { MarkAllReadButton } from './mark-all-read-button';

const TITLE_ID = 'avisos-titulo';

export default async function AvisosPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { real, viewed, viewAsEnded } = await requirePanelSession(); // cada página verifica; el layout no basta
  const member = viewed ?? real; // en "Ver como", los avisos de la persona vista, solo para mirar
  const onlyUnread = (await searchParams).ver === 'sin-leer';
  const items = await listNotifications(db, member.id, 50);
  // El número es el de la campanita (todos los sin leer); la lista filtrada sale de los 50 que se cargaron.
  const unreadCount = await countUnread(db, member.id);
  const shown = onlyUnread ? items.filter((i) => !i.readAt) : items;
  const days = groupByDay(shown, new Date());

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-[26px]">
      <PageHead
        id={TITLE_ID}
        eyebrow="Para ti"
        title="Avisos"
        className="rise"
        actions={!viewed && !viewAsEnded && items.some((i) => !i.readAt) ? <MarkAllReadButton titleId={TITLE_ID} /> : undefined}
      />

      {items.length > 0 && <FilterChips onlyUnread={onlyUnread} unreadCount={unreadCount} className="rise" order={1} />}

      {items.length === 0 ? (
        <EmptyState
          className="rise"
          icon={<Bell />}
          title={
            <>
              Todo en <em className="hl">calma.</em>
            </>
          }
          action={
            <Link href="/panel" className={buttonVariants({ variant: 'outline' })}>
              Volver al inicio
            </Link>
          }
        >
          <p>Cuando haya algo para ti, te avisamos aquí y en la campanita.</p>
        </EmptyState>
      ) : shown.length === 0 ? (
        <EmptyState
          className="rise [--i:2]"
          icon={<Check />}
          title="No tienes avisos sin leer"
          action={
            <Link href="/panel/avisos" scroll={false} className={buttonVariants({ variant: 'outline' })}>
              Ver todos
            </Link>
          }
        >
          <p>Ya viste todo. Buen trabajo.</p>
        </EmptyState>
      ) : (
        days.map((day, i) => <DaySection key={day.items[0].id} label={day.label} items={day.items} order={i + 2} canOpen={!viewed && !viewAsEnded} />)
      )}
    </div>
  );
}

/** Un día de avisos: su título y su lista. El id del título sale de useId, no del orden ni del texto. */
function DaySection({ label, items, order, canOpen }: { label: string; items: NotificationView[]; order: number; canOpen: boolean }) {
  const headingId = useId();
  return (
    <section className="rise" style={{ '--i': order } as React.CSSProperties} aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2.5 ml-1 font-sans text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">
        {label}
      </h2>
      <ul className="rounded-lg bg-surface px-2 py-1 shadow-[0_0_0_1px_var(--line)]">
        {items.map((n, j) => {
          const unread = !n.readAt;
          const prevUnread = j > 0 && !items[j - 1].readAt;
          const action = notificationAction(n.href);
          return (
            <li
              key={n.id}
              className={cn(
                'flex flex-wrap items-center gap-x-3 rounded-[var(--r-m)] border-t px-2 py-1.5 transition-colors duration-[var(--t-base)] lg:flex-nowrap',
                j === 0 || unread || prevUnread ? 'border-transparent' : 'border-border',
                unread && 'bg-accent',
                unread && prevUnread && 'mt-1',
              )}
            >
              <form action={openNotificationAction.bind(null, n.id)} className="min-w-0 flex-1 basis-full lg:basis-0">
                <button
                  type="submit"
                  className="group flex min-h-16 w-full items-start gap-3.5 rounded-[var(--r-m)] py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--em)]"
                >
                  {n.actor ? (
                    <Avatar name={n.actor.name} src={n.actor.photoKey ? getPhotoStorage().url(n.actor.photoKey) : null} className="text-ink" />
                  ) : (
                    <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-ink">
                      <Bell className="size-5" />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span id={`aviso-${n.id}`} className={cn('leading-[1.4]', unread ? 'text-ink' : 'text-muted-foreground')}>
                      {unread && <span className="sr-only">Sin leer: </span>}
                      {n.message}
                    </span>
                    <span className="text-[15px] text-muted-foreground">{timeLabel(n.createdAt)}</span>
                  </span>
                  {unread && <span aria-hidden className="glow mt-2 size-[11px] shrink-0 rounded-full bg-[var(--hi)]" />}
                </button>
              </form>
              {action && unread && canOpen && (
                <form action={openNotificationAction.bind(null, n.id)} className="mb-2.5 ml-[58px] lg:m-0 lg:mr-1">
                  <Button type="submit" variant="tint" size="sm" aria-describedby={`aviso-${n.id}`}>
                    {action}
                  </Button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
