import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { can, requireMember } from '@/lib/session';
import { MyProfile } from './my-profile';
import { loadProfileData } from './profile-data';

export default async function MiPerfilPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'perfil.proponer')) return <NoAccess />;
  const data = await loadProfileData(db, member);

  return (
    <div className="mx-auto max-w-5xl">
      {/* Recibe el foco al retirar la solicitud (el aviso de arriba desaparece). */}
      <h1 id="mi-perfil-title" tabIndex={-1} className="font-heading text-4xl outline-none">
        Mi perfil
      </h1>
      <p className="mb-8 text-muted-foreground">Lo que tus alumnas ven de ti en la página del estudio.</p>
      {!data ? (
        <div role="status" className="flex max-w-2xl flex-col gap-2 rounded-2xl bg-secondary p-5">
          <p className="font-medium">Tu cuenta todavía no está ligada a tu ficha del equipo.</p>
          <p>Pídele a una dueña del estudio que la ligue desde Usuarios. Después podrás proponer cambios a tu bio, tu certificación y tu foto aquí.</p>
        </div>
      ) : (
        <MyProfile initial={data} />
      )}
    </div>
  );
}
