import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { puesto, user } from '@/db/schema';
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
  // El renglón de su cuenta dice con qué puesto entra (cuentaDeFicha), con su nombre de la tabla. El `innerJoin` no esconde a nadie:
  // `user.role` tiene llave a `puesto.clave` (restrict) y la regla `user_con_puesto` (0026) obliga a llevarlo salvo a Soporte, que nunca queda ligada a una ficha.
  const [linkedAccount = null] = t.userId
    ? await db.select({ id: user.id, puesto: puesto.nombre }).from(user).innerJoin(puesto, eq(puesto.clave, user.role)).where(eq(user.id, t.userId))
    : [];
  const publicada = await estaPublicada(db, t.id);

  return (
    // El encabezado (con el nombre guardado) lo pone la ficha; la vuelta a Equipo, las migas del armazón.
    <AnchoPagina>
      <CrumbName name={t.name} />
      <TeamMemberForm
        initial={{ name: t.name, certification: t.certification, bio: t.bio, kind: t.kind, photoId: t.photoId }}
        existing={{ id: t.id, version: t.version, visible: t.visible, photoUrl: t.photo?.small ?? null, photoSources: t.photo ? { large: t.photo.large, original: t.photo.original, crop: t.photo.crop } : null, linkedAccount, publicada }}
        puedeCuentas={can(member, 'cuentas.gestionar')}
      />
    </AnchoPagina>
  );
}
