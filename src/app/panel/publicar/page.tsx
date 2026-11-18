import { PublishReview, ReviewTitle } from '@/components/publish/publish-review';
import { NoAccess } from '@/components/shell/no-access';
import { can, requireMember } from '@/lib/session';

export default async function PublicarPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'web.publicar')) return <NoAccess />;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <ReviewTitle className="font-heading text-4xl" />
        <p className="text-muted-foreground">Revisa qué cambia en tu página antes de publicarlo.</p>
      </div>
      <PublishReview />
    </div>
  );
}
