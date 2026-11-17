import { Shell } from '@/components/shell/shell';
import { db } from '@/db';
import { can, requireMember } from '@/lib/session';
import { countPendingRequests } from '@/lib/team/requests';

// Los layouts no se vuelven a ejecutar al navegar entre páginas hermanas:
// por eso cada página también llama a requireMember(). No dependas solo de este.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const pending = can(member, 'perfil.aprobar') ? await countPendingRequests(db, member) : 0;
  return (
    <Shell member={{ name: member.name, permissions: [...member.permissions] }} badges={{ '/panel/equipo': pending }}>
      {children}
    </Shell>
  );
}
