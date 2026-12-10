import { notFound } from 'next/navigation';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { canChangeEmail, pendingEmailChange } from '@/lib/accounts/email-change';
import { getMember, listLinkableTeamMembers } from '@/lib/accounts/service';
import { lastSignInLabel, longDate } from '@/lib/dates';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { listarPuestos } from '@/lib/puestos/leer';
import { can, requirePanelSession } from '@/lib/session';
import { hasOpenRequest } from '@/lib/team/requests';
import { MemberEditor } from './member-editor';

export default async function PersonaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { real, viewed } = await requirePanelSession(); // cada página verifica; el layout no basta
  const me = viewed ?? real;
  if (!can(me, 'cuentas.gestionar')) return <NoAccess />;
  const member = await getMember(db, id);
  if (!member) notFound();
  const [options, openRequest, templates, canEmail, pendingEmail, puestos] = await Promise.all([
    listLinkableTeamMembers(db, id),
    member.teamMember ? hasOpenRequest(db, member.teamMember.id) : false,
    // Las plantillas guardadas (no las de fábrica): "Volver a lo normal" y "Extra para una coach" se miden contra ellas.
    getAllRoleTemplates(db),
    canChangeEmail(db, me, id),
    pendingEmailChange(db, id),
    listarPuestos(db),
  ]);
  return (
    <>
      <CrumbName name={member.name} />
      <MemberEditor
        member={{
          id: member.id,
          name: member.name,
          email: member.email,
          role: member.role,
          active: member.active,
          invitationPending: member.invitationPending,
          permissions: member.permissions,
          lastSignIn: lastSignInLabel(member.lastSignInAt),
          since: longDate(member.createdAt),
          photoUrl: member.photoKey ? getPhotoStorage().url(member.photoKey) : null,
        }}
        email={{ canChange: canEmail && member.active, pending: pendingEmail }}
        isSelf={member.id === me.id}
        canViewAs={!viewed && member.id !== me.id && member.active}
        templates={templates}
        puestos={puestos}
        team={{ linked: member.teamMember, options, openRequest }}
      />
    </>
  );
}
