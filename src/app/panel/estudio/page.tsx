import { UnpublishedNote } from '@/components/publish/unpublished-note';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { can, requireMember } from '@/lib/session';
import { readAllSettings } from '@/lib/settings/service';
import { StudioSettings } from './studio-settings';

export default async function EstudioPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'estudio.ver')) return <NoAccess />;
  const all = await readAllSettings(db);
  const plain = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v ? { value: v.value, version: v.version } : null]));
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-heading text-4xl">Datos del estudio</h1>
      <p className="mb-8 text-muted-foreground">Lo que tus alumnas ven en tu página para encontrarte y escribirte.</p>
      <div className="-mt-4 mb-8 empty:hidden">
        <UnpublishedNote canEdit={can(member, 'estudio.editar')} area="estudio" />
      </div>
      <StudioSettings initial={plain as Parameters<typeof StudioSettings>[0]['initial']} canEdit={can(member, 'estudio.editar')} />
    </div>
  );
}
