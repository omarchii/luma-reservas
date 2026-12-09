import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { gruposPara, veAjustes } from '@/lib/panel/ajustes-registro';
import { can, requireMember } from '@/lib/session';
import { countPendingRequests } from '@/lib/team/requests';
import { AjustesLista } from './ajustes-lista';

/** Ajustes (spec del panel §9): sin ningún renglón no hay Ajustes, tampoco por la dirección. */
export default async function AjustesPage() {
  const member = await requireMember();
  if (!veAjustes(member.permissions)) return <NoAccess />;
  const porRevisar = can(member, 'perfil.aprobar') ? await countPendingRequests(db, member) : 0;
  return <AjustesLista grupos={gruposPara(member.permissions)} porRevisar={porRevisar} />;
}
