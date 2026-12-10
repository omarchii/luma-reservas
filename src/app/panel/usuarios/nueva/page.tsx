import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { fichaInicial } from '@/lib/accounts/ficha-inicial';
import { listLinkableTeamMembers } from '@/lib/accounts/service';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { listarPuestos } from '@/lib/puestos/leer';
import { can, requireMember } from '@/lib/session';
import { NewMemberPage } from './new-member-form';

/** «Agregar persona» en su propia página. Desde la ficha del equipo («Invitar al panel») llega con `?ficha=<id>`. */
export default async function NuevaPersonaPage({ searchParams }: { searchParams: Promise<{ ficha?: string | string[] }> }) {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const [templates, teamOptions, puestos, { ficha }] = await Promise.all([getAllRoleTemplates(db), listLinkableTeamMembers(db), listarPuestos(db), searchParams]);
  return (
    <div className="flex w-full max-w-xl flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Permisos" eyebrowPhoneOnly title="Agregar" highlight="persona" />
      <section className="rounded-card bg-surface p-5 shadow-card lg:p-6">
        <NewMemberPage templates={templates} teamOptions={teamOptions} puestos={puestos} inicial={fichaInicial(ficha, teamOptions)} />
      </section>
    </div>
  );
}
