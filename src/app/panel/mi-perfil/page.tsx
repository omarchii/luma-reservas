import { Link2Off, User } from 'lucide-react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { RenglonDato } from '@/components/kit/renglon-dato';
import { NoAccess } from '@/components/shell/no-access';
import { Card } from '@/components/ui/card';
import { db } from '@/db';
import { can, requireMember } from '@/lib/session';
import { MyProfile } from './my-profile';
import { loadProfileData } from './profile-data';

export default async function MiPerfilPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'perfil.proponer')) {
    // Gerencia (quien edita las fichas) llega aquí por la dirección: le dice dónde se cambian (bloque 5, `miperfil`).
    return can(member, 'equipo.editar') ? (
      <NoAccess icono={<User />} titulo="Mi perfil es de las coaches" texto="La ficha de cada quien la cambias tú, en Equipo." ir={{ href: '/panel/equipo', etiqueta: 'Ir a Equipo' }} />
    ) : (
      <NoAccess />
    );
  }
  const data = await loadProfileData(db, member);

  // Con el tope de la página (`AnchoPagina`, crítica 1, F4): MyProfile lo pone alrededor de su `ConLado`; sin ficha, aquí.
  if (data) return <MyProfile initial={data} />;
  return (
    <AnchoPagina className="flex flex-col gap-6">
      <PageHead eyebrow="Mi perfil" title="Así te ven en LÜMA" className="rise" />
      <Card role="status" className="rise max-w-2xl gap-0 px-5 py-2 lg:px-6" style={{ '--i': 1 } as React.CSSProperties}>
        <RenglonDato icono={<Link2Off />} titulo="Tu cuenta todavía no está ligada a tu ficha del equipo." apoyo="Pídele a Gerencia que la ligue desde Permisos." />
      </Card>
    </AnchoPagina>
  );
}
