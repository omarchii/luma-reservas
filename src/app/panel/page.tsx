import { PendingCard, PublishStatusLine } from '@/components/publish/pending-card';
import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { NAV_ICONS } from '@/components/shell/nav-icons';
import { NAV_ITEMS, isAllowed } from '@/components/shell/nav-items';
import { db } from '@/db';
import { listRecentAudit } from '@/lib/audit';
import { formatWhen } from '@/lib/dates';
import { greetingFor } from '@/lib/greeting';
import { can, requireMember } from '@/lib/session';
import { listPendingRequests } from '@/lib/team/requests';
import { requestTitle } from '@/lib/text';

export default async function InicioPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const firstName = member.name.trim().split(/\s+/)[0];
  const shortcuts = NAV_ITEMS.filter((i) => i.href !== '/panel' && i.group !== 'para-ti' && i.sidebar !== false && isAllowed(i, member.permissions));
  const pending = can(member, 'perfil.aprobar') ? await listPendingRequests(db, member) : [];
  const recent = can(member, 'cuentas.gestionar') ? await listRecentAudit(db, 8) : [];
  const now = new Date();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10">
      <header>
        <h1 className="mb-2 font-heading text-4xl">
          {greetingFor(now)}, {firstName}
        </h1>
        <p className="text-muted-foreground">Este es tu espacio en LÜMA.</p>
        <PublishStatusLine />
      </header>

      <PendingCard />
      <UnpublishedNote canEdit={can(member, 'estudio.editar') || can(member, 'equipo.editar') || can(member, 'galeria.editar')} />

      {pending.length > 0 && (
        <section aria-labelledby="pendientes" className="flex flex-col gap-3">
          <h2 id="pendientes" className="font-heading text-2xl">Por revisar</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-primary/40 bg-card">
            {pending.map((p) => (
              <li key={p.id}>
                <Link href={`/panel/equipo/solicitudes/${p.id}`} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-muted">
                  <span className="flex-1">
                    {requestTitle(p.name, p.changes)}
                  </span>
                  <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shortcuts.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {shortcuts.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            return (
              <Link key={item.href} href={item.href} className="flex min-h-24 items-center gap-4 rounded-2xl border border-border bg-card p-5 hover:border-primary">
                <Icon className="size-6 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block text-lg font-medium">{item.label}</span>
                  <span className="text-base text-muted-foreground">{item.description}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="text-muted-foreground">Todavía no tienes secciones. Si necesitas una, pídele acceso a una dueña.</p>
      )}

      {recent.length > 0 && (
        <section aria-labelledby="ultimos" className="flex flex-col gap-3">
          <h2 id="ultimos" className="font-heading text-2xl">Lo último que cambió</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
            {recent.map((a) => (
              <li key={a.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <span>
                  <span className="font-medium">{a.actorName ?? 'El sistema'}</span>
                  <span className="block text-muted-foreground">{a.summary}</span>
                </span>
                <span className="shrink-0 text-base text-muted-foreground">{formatWhen(a.createdAt, now)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
