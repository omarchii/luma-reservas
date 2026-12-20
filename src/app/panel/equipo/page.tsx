import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { formatWhen } from '@/lib/dates';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { listPendingRequests } from '@/lib/team/requests';
import { listTeam } from '@/lib/team/service';
import { requestTitle } from '@/lib/text';
import { TeamScreen } from './team-list';

export default async function EquipoPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const canEdit = can(member, 'equipo.editar');
  const canApprove = can(member, 'perfil.aprobar');
  if (!canEdit && !canApprove) return <NoAccess />;
  const [pending, team] = await Promise.all([canApprove ? listPendingRequests(db, member) : [], listTeam(db, getPhotoStorage())]);
  const photoOf = new Map(team.map((t) => [t.id, t.photo?.small ?? null]));

  return (
    <AnchoPagina>
      <TeamScreen
        canEdit={canEdit}
        note={<UnpublishedNote canEdit={canEdit} area="equipo" />}
        requests={
          canApprove
            ? pending.map((p) => ({
                id: p.id,
                name: p.name,
                title: requestTitle(p.name, p.changes),
                when: formatWhen(p.updatedAt),
                photoUrl: photoOf.get(p.teamMemberId) ?? null,
              }))
            : null
        }
        initial={team.map((t) => ({
          id: t.id,
          name: t.name,
          role: t.role,
          certification: t.certification,
          visible: t.visible,
          photoUrl: t.photo?.small ?? null,
        }))}
      />
    </AnchoPagina>
  );
}
