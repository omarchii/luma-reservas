import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { can, requireMember } from '@/lib/session';
import { TeamMemberForm } from '../team-member-form';

/**
 * Agregar al equipo a pantalla completa: la usa el celular. En computadora, Equipo abre lo mismo en una
 * hoja; esta ruta sigue sirviendo si alguien llega directo. Las migas y "‹ Equipo" los pone el armazón.
 */
export default async function NuevaFichaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'equipo.editar')) return <NoAccess />;
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 lg:gap-8">
      <PageHead eyebrow="Equipo" title="Agregar al" highlight="equipo" description="Escribe lo básico y ponle su foto. Puedes cambiar todo después." />
      <TeamMemberForm />
    </div>
  );
}
