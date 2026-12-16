import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { NoAccess } from '@/components/shell/no-access';
import { PUESTO_YA_NO_EXISTE } from '@/lib/puestos/cambiar';
import { can, requireMember } from '@/lib/session';
import { PaginaPuesto } from '../pagina-puesto';

/** Un puesto nuevo (spec del panel, parte 1, sección 9, «Puesto nuevo»). Solo con `cuentas.gestionar`; las migas salen de `NOMBRES_DE_HIJAS` («Puesto nuevo»). */
export default async function PuestoNuevoPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  return (
    <AnchoPagina>
      <PaginaPuesto puesto={null} textos={{ yaNoExiste: PUESTO_YA_NO_EXISTE }} />
    </AnchoPagina>
  );
}
