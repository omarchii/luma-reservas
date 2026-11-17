import { Users } from 'lucide-react';
import Link from 'next/link';
import { greetingFor } from '@/lib/greeting';
import { can, requireMember } from '@/lib/session';

export default async function InicioPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const firstName = member.name.trim().split(/\s+/)[0];
  const canUsers = can(member, 'cuentas.gestionar');
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-2 font-heading text-4xl">
        {greetingFor(new Date())}, {firstName}
      </h1>
      <p className="mb-8 text-muted-foreground">Desde aquí manejas lo que se ve en tu página.</p>
      {canUsers ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Link href="/panel/usuarios" className="flex min-h-24 items-center gap-4 rounded-2xl border border-border bg-card p-5 hover:border-primary">
            <Users className="size-6 text-primary" aria-hidden />
            <span>
              <span className="block text-lg font-medium">Usuarios</span>
              <span className="text-sm text-muted-foreground">Quién entra al sistema y qué puede hacer</span>
            </span>
          </Link>
        </div>
      ) : (
        <p className="text-muted-foreground">Pronto verás aquí accesos a lo que puedes hacer.</p>
      )}
    </div>
  );
}
