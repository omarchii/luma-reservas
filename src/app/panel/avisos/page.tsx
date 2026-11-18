import { ChevronRight } from 'lucide-react';
import { db } from '@/db';
import { formatWhen } from '@/lib/dates';
import { listNotifications } from '@/lib/notifications/service';
import { requirePanelSession } from '@/lib/session';
import { cn } from '@/lib/utils';
import { openNotificationAction } from './actions';
import { MarkAllReadButton } from './mark-all-read-button';

const TITLE_ID = 'avisos-titulo';

export default async function AvisosPage() {
  const { real, viewed, viewAsEnded } = await requirePanelSession(); // cada página verifica; el layout no basta
  const member = viewed ?? real; // en "Ver como", los avisos de la persona vista, solo para mirar
  const items = await listNotifications(db, member.id, 50);
  const now = new Date();

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 id={TITLE_ID} tabIndex={-1} className="font-heading text-4xl outline-none">
            Avisos
          </h1>
          <p className="text-muted-foreground">Lo que necesita tu atención en el sistema.</p>
        </div>
        {!viewed && !viewAsEnded && items.some((i) => !i.readAt) && <MarkAllReadButton titleId={TITLE_ID} />}
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl bg-secondary p-5">No tienes avisos. Cuando haya algo para ti, aparecerá aquí y en la campanita.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {items.map((n) => (
            <li key={n.id}>
              <form action={openNotificationAction.bind(null, n.id)}>
                <button type="submit" className="flex min-h-16 w-full items-center gap-4 px-5 py-3 text-left hover:bg-muted">
                  <span aria-hidden className={cn('size-3 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-primary')} />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block', !n.readAt && 'font-medium')}>
                      {!n.readAt && <span className="sr-only">Nuevo: </span>}
                      {n.message}
                    </span>
                    <span className="block text-base text-muted-foreground">{formatWhen(n.createdAt, now)}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
