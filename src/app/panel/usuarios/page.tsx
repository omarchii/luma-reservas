import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { listLinkableTeamMembers, listMembers } from '@/lib/accounts/service';
import { lastSignInLabel } from '@/lib/dates';
import { ROLE_LABELS } from '@/lib/permissions/catalog';
import { shortPermissions } from '@/lib/permissions/describe';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { UsersView, type UserRow } from './users-view';

export default async function UsuariosPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const [members, templates, teamOptions] = await Promise.all([listMembers(db), getAllRoleTemplates(db), listLinkableTeamMembers(db)]);
  const storage = getPhotoStorage();
  const now = new Date();
  const rows: UserRow[] = members.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    role: m.role,
    roleLabel: m.role ? ROLE_LABELS[m.role] : 'Sin rol',
    canChange: shortPermissions(m.permissions),
    lastSignIn: lastSignInLabel(m.lastSignInAt, now),
    status: !m.active ? 'off' : m.invitationPending ? 'invited' : 'active',
    photoUrl: m.photoKey ? storage.url(m.photoKey) : null,
    isSelf: m.id === member.id,
  }));
  // Tú primero, como en el diseño; las demás por nombre.
  rows.sort((a, b) => Number(b.isSelf) - Number(a.isSelf));
  return <UsersView rows={rows} newMember={{ templates, teamOptions }} />;
}
