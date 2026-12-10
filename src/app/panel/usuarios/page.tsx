import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { listLinkableTeamMembers, listMembers } from '@/lib/accounts/service';
import { lastSignInLabel } from '@/lib/dates';
import { shortPermissions } from '@/lib/permissions/describe';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { listarPuestos } from '@/lib/puestos/leer';
import { SIN_PUESTO_NOMBRE } from '@/lib/puestos/nombres';
import { can, requireMember } from '@/lib/session';
import { UsersView, type UserRow } from './users-view';

export default async function UsuariosPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const [members, templates, teamOptions, puestos] = await Promise.all([listMembers(db), getAllRoleTemplates(db), listLinkableTeamMembers(db), listarPuestos(db)]);
  const nombreDe = new Map(puestos.map((p) => [p.clave, p.nombre]));
  const storage = getPhotoStorage();
  const now = new Date();
  const rows: UserRow[] = members.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    role: m.role,
    roleLabel: (m.role && nombreDe.get(m.role)) || SIN_PUESTO_NOMBRE,
    canChange: shortPermissions(m.permissions),
    lastSignIn: lastSignInLabel(m.lastSignInAt, now),
    status: !m.active ? 'off' : m.invitationPending ? 'invited' : 'active',
    photoUrl: m.photoKey ? storage.url(m.photoKey) : null,
    isSelf: m.id === member.id,
  }));
  // Tú primero, como en el diseño; las demás por nombre.
  rows.sort((a, b) => Number(b.isSelf) - Number(a.isSelf));
  return <UsersView rows={rows} newMember={{ templates, teamOptions, puestos }} />;
}
