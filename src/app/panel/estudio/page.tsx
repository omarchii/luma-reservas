import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { can, requireMember } from '@/lib/session';
import { readAllSettings } from '@/lib/settings/service';
import { StudioSettings } from './studio-settings';
import type { Initial } from './use-studio-form';

export default async function EstudioPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'estudio.ver')) return <NoAccess />;
  const all = await readAllSettings(db);
  const plain = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v ? { value: v.value, version: v.version } : null])) as Initial;
  return (
    <AnchoPagina>
      <StudioSettings initial={plain} canEdit={can(member, 'estudio.editar')} />
    </AnchoPagina>
  );
}
