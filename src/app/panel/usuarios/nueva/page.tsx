import Link from 'next/link';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { can, requireMember } from '@/lib/session';
import { NewMemberForm } from './new-member-form';

export default async function NuevaPersonaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const templates = await getAllRoleTemplates(db);
  const catalog = PERMISSION_CATALOG.map(({ key, label, description }) => ({ key, label, description }));
  return (
    <div className="mx-auto max-w-xl">
      <Link href="/panel/usuarios" className="mb-4 inline-flex min-h-12 items-center text-primary hover:underline">
        ← Usuarios
      </Link>
      <h1 className="font-heading text-4xl">Agregar persona</h1>
      <p className="mb-6 text-muted-foreground">Le llegará un correo para que elija su contraseña.</p>
      <NewMemberForm templates={templates} catalog={catalog} />
    </div>
  );
}
