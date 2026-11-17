import { Shell } from '@/components/shell/shell';
import { requireMember } from '@/lib/session';

// Los layouts no se vuelven a ejecutar al navegar entre páginas hermanas:
// por eso cada página también llama a requireMember(). No dependas solo de este.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  return <Shell member={{ name: member.name, permissions: [...member.permissions] }}>{children}</Shell>;
}
