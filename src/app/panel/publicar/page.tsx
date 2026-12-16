import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PublishPageHead, PublishReview } from '@/components/publish/publish-review';
import { NoAccess } from '@/components/shell/no-access';
import { can, requireMember } from '@/lib/session';

export default async function PublicarPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'web.publicar')) return <NoAccess />;
  return (
    <AnchoPagina>
      <PublishReview cabeza={<PublishPageHead />} />
    </AnchoPagina>
  );
}
