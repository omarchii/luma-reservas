import { eq } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { user } from '@/db/schema';
import { getPhotoStorage } from '@/lib/photos/storage';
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

  return (
    <div className="mx-auto max-w-5xl">
      <CrumbName name={t.name} />
      <Link href="/panel/equipo" className="mb-4 inline-flex min-h-12 items-center text-primary hover:underline">
        ← Equipo
      </Link>
      <h1 className="mb-6 font-heading text-4xl">{t.name}</h1>
      <TeamMemberForm
        initial={{ name: t.name, role: t.role, certification: t.certification, bio: t.bio, kind: t.kind, photoId: t.photoId }}
        existing={{ id: t.id, version: t.version, visible: t.visible, photoUrl: t.photo?.small ?? null, linkedAccount: account ?? null }}
      />
    </div>
  );
}
