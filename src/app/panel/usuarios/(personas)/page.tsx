import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { can, requireMember } from '@/lib/session';
import { leerListaPermisos } from '../leer-lista';
import { VistaPermisos } from '../users-view';

export default async function PermisosPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  return <VistaPermisos {...await leerListaPermisos(db, member.id)} />;
}
