import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { user } from '@/db/schema';
import { ROLE_LABELS, toRoleKey } from '@/lib/permissions/catalog';
import { getPhotoStorage } from '@/lib/photos/storage';
import { estaPublicada } from '@/lib/publish/service';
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
  const [account] = t.userId ? await db.select({ id: user.id, role: user.role }).from(user).where(eq(user.id, t.userId)) : [];
  // El renglón de su cuenta dice con qué puesto entra (cuentaDeFicha); sin puesto conocido, null.
  const k = account ? toRoleKey(account.role) : null;
  const linkedAccount = account ? { id: account.id, puesto: k ? ROLE_LABELS[k] : null } : null;
  const publicada = await estaPublicada(db, t.id);

  return (
    // El encabezado (con el nombre guardado) lo pone la ficha; la vuelta a Equipo, las migas del armazón.
    <div className="mx-auto max-w-[1100px] pb-8">
      <CrumbName name={t.name} />
      <TeamMemberForm
        initial={{ name: t.name, certification: t.certification, bio: t.bio, kind: t.kind, photoId: t.photoId }}
        existing={{ id: t.id, version: t.version, visible: t.visible, photoUrl: t.photo?.small ?? null, photoSources: t.photo ? { large: t.photo.large, original: t.photo.original, crop: t.photo.crop } : null, linkedAccount, publicada }}
        puedeCuentas={can(member, 'cuentas.gestionar')}
      />
    </div>
  );
}
