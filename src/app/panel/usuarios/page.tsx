import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { NoAccess } from '@/components/shell/no-access';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { db } from '@/db';
import { listMembers } from '@/lib/accounts/service';
import { ROLE_LABELS } from '@/lib/permissions/catalog';
import { can, requireMember } from '@/lib/session';
import { cn } from '@/lib/utils';

export default async function UsuariosPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const members = await listMembers(db);
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-4xl">Usuarios</h1>
          <p className="text-muted-foreground">Las personas del equipo que entran al sistema.</p>
        </div>
        <Link href="/panel/usuarios/nueva" className={cn(buttonVariants(), 'rounded-full')}>
          <Plus className="size-5" aria-hidden /> Agregar persona
        </Link>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {members.map((m) => {
          const status = !m.active ? 'Desactivada' : m.invitationPending ? 'Invitación enviada' : null;
          return (
            <li key={m.id}>
              <Link href={`/panel/usuarios/${m.id}`} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-muted">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-medium" aria-hidden>
                  {m.name.charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {m.name}
                    {m.id === member.id && <span className="font-normal text-muted-foreground"> (tú)</span>}
                  </span>
                  <span className="block truncate text-base text-muted-foreground">{m.email}</span>
                  <span className="block text-base text-muted-foreground sm:hidden">
                    {m.role ? ROLE_LABELS[m.role] : null}
                    {m.role && status ? ' · ' : null}
                    {status && <span className={!m.active ? 'font-medium text-destructive' : undefined}>{status}</span>}
                  </span>
                </span>
                <span className="hidden flex-wrap justify-end gap-2 sm:flex">
                  {m.role && <Badge variant="secondary">{ROLE_LABELS[m.role]}</Badge>}
                  {status && <Badge variant="outline">{status}</Badge>}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
