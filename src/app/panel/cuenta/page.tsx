import Link from 'next/link';
import { ROLE_LABELS } from '@/lib/permissions/catalog';
import { can, requireMember } from '@/lib/session';
import { AccountActions } from './account-actions';

export default async function CuentaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-6 font-heading text-4xl">Mi cuenta</h1>
      <div className="mb-6 rounded-2xl border border-border bg-card p-6">
        <p className="text-xl font-medium">{member.name}</p>
        <p className="text-muted-foreground">{member.email}</p>
        {member.role && <p className="mt-2 text-base">{ROLE_LABELS[member.role]}</p>}
      </div>
      {can(member, 'cuentas.gestionar') && (
        <Link href="/panel/usuarios" className="mb-4 flex min-h-12 items-center rounded-xl border border-border bg-card px-5 hover:border-primary">
          Usuarios del equipo
        </Link>
      )}
      <AccountActions email={member.email} />
    </div>
  );
}
