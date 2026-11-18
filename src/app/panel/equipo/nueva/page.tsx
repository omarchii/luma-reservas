import Link from 'next/link';
import { NoAccess } from '@/components/shell/no-access';
import { can, requireMember } from '@/lib/session';
import { TeamMemberForm } from '../team-member-form';

export default async function NuevaFichaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'equipo.editar')) return <NoAccess />;
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/panel/equipo" className="mb-4 inline-flex min-h-12 items-center text-primary hover:underline">
        ← Equipo
      </Link>
      <h1 className="mb-6 font-heading text-4xl">Agregar al equipo</h1>
      <TeamMemberForm />
    </div>
  );
}
