import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { NoAccess } from '@/components/shell/no-access';
import { buttonVariants } from '@/components/ui/button';
import { db } from '@/db';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { listPendingRequests } from '@/lib/team/requests';
import { listTeam } from '@/lib/team/service';
import { requestTitle } from '@/lib/text';
import { cn } from '@/lib/utils';
import { TeamList } from './team-list';

export default async function EquipoPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const canEdit = can(member, 'equipo.editar');
  const canApprove = can(member, 'perfil.aprobar');
  if (!canEdit && !canApprove) return <NoAccess />;
  const [pending, team] = await Promise.all([canApprove ? listPendingRequests(db, member) : [], listTeam(db, getPhotoStorage())]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-4xl">Equipo</h1>
          <p className="text-muted-foreground">Las coaches y fundadoras que salen en tu página.</p>
        </div>
        {canEdit && (
          <Link href="/panel/equipo/nueva" className={cn(buttonVariants(), 'rounded-full')}>
            <Plus className="size-5" aria-hidden /> Agregar al equipo
          </Link>
        )}
      </div>

      <UnpublishedNote canEdit={canEdit} area="equipo" />

      {canApprove && (
        <section aria-labelledby="solicitudes" className="flex flex-col gap-3">
          <h2 id="solicitudes" className="font-heading text-2xl">
            Solicitudes por revisar
          </h2>
          {pending.length === 0 ? (
            <p className="text-muted-foreground">No hay solicitudes. Cuando una coach pida cambiar su perfil, aparecerá aquí.</p>
          ) : (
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
          )}
        </section>
      )}

      <TeamList
        canEdit={canEdit}
        initial={team.map((t) => ({ id: t.id, name: t.name, role: t.role, visible: t.visible, photoUrl: t.photo?.small ?? null }))}
      />
    </div>
  );
}
