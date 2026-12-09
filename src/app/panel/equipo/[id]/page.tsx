import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { user } from '@/db/schema';
import { getPhotoStorage } from '@/lib/photos/storage';
import { lastDone } from '@/lib/publish/service';
import type { SiteSnapshot } from '@/lib/publish/site';
import { can, requireMember } from '@/lib/session';
import { getTeamMember } from '@/lib/team/service';
import { TeamMemberForm } from '../team-member-form';

export default async function FichaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await requireMember(); // cada página verifica; el layout no basta
  // Quien solo aprueba solicitudes no edita fichas: la lista de Equipo no le enlaza aquí.
  if (!can(member, 'equipo.editar')) return <NoAccess />;
  const t = await getTeamMember(db, getPhotoStorage(), id); // un id que no es uuid da null
  if (!t) notFound();
  const [account] = t.userId ? await db.select({ name: user.name, email: user.email }).from(user).where(eq(user.id, t.userId)) : [];
  const publicada = !!((await lastDone(db))?.snapshot as SiteSnapshot | undefined)?.equipo.some((m) => m.id === t.id);

  return (
    // El encabezado (con el nombre guardado) lo pone la ficha; la vuelta a Equipo, las migas del armazón.
    <div className="mx-auto max-w-[1100px] pb-8">
      <CrumbName name={t.name} />
      <TeamMemberForm
        initial={{ name: t.name, certification: t.certification, bio: t.bio, kind: t.kind, photoId: t.photoId }}
        existing={{ id: t.id, version: t.version, visible: t.visible, photoUrl: t.photo?.small ?? null, photoSources: t.photo ? { large: t.photo.large, original: t.photo.original, crop: t.photo.crop } : null, linkedAccount: account ?? null, publicada }}
      />
    </div>
  );
}
