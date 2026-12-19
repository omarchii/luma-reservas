import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { NoAccess } from '@/components/shell/no-access';
import { can, requireMember } from '@/lib/session';
import { TeamMemberForm } from '../team-member-form';

/**
 * Agregar al equipo a pantalla completa: la usa el celular. En computadora, Equipo abre lo mismo en una
 * hoja; esta ruta sigue sirviendo si alguien llega directo. Las migas, la ✕ y «LÜMA» los pone el armazón; el
 * título, `TeamMemberForm` (va dentro de su página con columna).
 */
export default async function NuevaFichaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'equipo.editar')) return <NoAccess />;
  return (
    <AnchoPagina>
      <TeamMemberForm />
    </AnchoPagina>
  );
}
