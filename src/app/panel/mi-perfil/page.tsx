import { PageHead } from '@/components/kit/page-head';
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
    <div className="mx-auto max-w-6xl">
      {!data ? (
        <div className="flex flex-col gap-6">
          <PageHead eyebrow="Mi perfil" title="Así te ven en" highlight="LÜMA" description="Tu foto y tu texto en lumapilates.mx. Lo que cambies pasa primero por una dueña." />
          <div role="status" className="flex max-w-2xl flex-col gap-2 rounded-[var(--r-l)] bg-tint p-5">
            <p className="font-medium">Tu cuenta todavía no está ligada a tu ficha del equipo.</p>
            <p>Pídele a una dueña del estudio que la ligue desde Usuarios. Después podrás proponer cambios a tu presentación, tu certificación y tu foto aquí.</p>
          </div>
        </div>
      ) : (
        <MyProfile initial={data} />
      )}
    </div>
  );
}
