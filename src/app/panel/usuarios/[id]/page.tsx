import { notFound } from 'next/navigation';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { getMember } from '@/lib/accounts/service';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { can, requireMember } from '@/lib/session';
import { MemberEditor } from './member-editor';

export default async function PersonaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMember(); // cada página verifica; el layout no basta
  if (!can(me, 'cuentas.gestionar')) return <NoAccess />;
  const member = await getMember(db, id);
  if (!member) notFound();
  const catalog = PERMISSION_CATALOG.map(({ key, label, description }) => ({ key, label, description }));
  return <MemberEditor member={member} isSelf={member.id === me.id} catalog={catalog} />;
}
