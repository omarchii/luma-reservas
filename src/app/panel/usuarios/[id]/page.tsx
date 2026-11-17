import { notFound } from 'next/navigation';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { getMember, listLinkableTeamMembers } from '@/lib/accounts/service';
import { PERMISSION_OPTIONS } from '@/lib/permissions/catalog';
import { can, requireMember } from '@/lib/session';
import { hasOpenRequest } from '@/lib/team/requests';
import { MemberEditor } from './member-editor';

export default async function PersonaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMember(); // cada página verifica; el layout no basta
  if (!can(me, 'cuentas.gestionar')) return <NoAccess />;
  const member = await getMember(db, id);
  if (!member) notFound();
  const [options, openRequest] = await Promise.all([
    listLinkableTeamMembers(db, id),
    member.teamMember ? hasOpenRequest(db, member.teamMember.id) : false,
  ]);
  return (
    <MemberEditor
      member={member}
      isSelf={member.id === me.id}
      catalog={PERMISSION_OPTIONS}
      team={{ linked: member.teamMember, options, openRequest }}
    />
  );
}
