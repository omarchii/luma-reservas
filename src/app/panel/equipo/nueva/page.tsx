import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { can, requireMember } from '@/lib/session';
import { TeamMemberForm } from '../team-member-form';

/**
 * Agregar al equipo a pantalla completa: la usa el celular. En computadora, Equipo abre lo mismo en una
 * hoja; esta ruta sigue sirviendo si alguien llega directo. Las migas, la ✕ y «LÜMA» los pone el armazón; en
 * celular, «Ajustes» arriba del título (decisión 10). Sin renglón de apoyo (D-54).
 */
export default async function NuevaFichaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'equipo.editar')) return <NoAccess />;
  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-6 pb-8">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Agregar al" highlight="equipo" />
      <TeamMemberForm />
    </div>
  );
}
