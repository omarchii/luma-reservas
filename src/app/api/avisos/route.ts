import { db } from '@/db';
import { countUnread } from '@/lib/notifications/service';
import { getCurrentMember } from '@/lib/session';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Lo consulta la campanita cada minuto y al volver a la pestaña. Solo da el número de quien ve la pantalla:
 * en "Ver como", el de la persona vista (igual que el armazón y la pantalla Avisos).
 */
export async function GET() {
  const member = await getCurrentMember();
  if (!member) return Response.json({ unread: 0 }, { status: 401, headers: NO_STORE });
  return Response.json({ unread: await countUnread(db, member.id) }, { headers: NO_STORE });
}
