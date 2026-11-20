import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { listLinkableTeamMembers } from '@/lib/accounts/service';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { can, requireMember } from '@/lib/session';
import { NewMemberPage } from './new-member-form';

export default async function NuevaPersonaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const [templates, teamOptions] = await Promise.all([getAllRoleTemplates(db), listLinkableTeamMembers(db)]);
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <PageHead eyebrow="Usuarios" title="Agregar" highlight="persona" />
      <section className="rounded-lg bg-surface p-5 shadow-[0_0_0_1px_var(--line)] md:p-6">
        <NewMemberPage templates={templates} teamOptions={teamOptions} />
      </section>
    </div>
  );
}
