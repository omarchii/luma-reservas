import { db } from '@/db';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getPublisher } from '@/lib/publish/providers';
import { getPublishView, refreshPublication } from '@/lib/publish/service';
import { getCurrentMember } from '@/lib/session';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * La consulta el panel al cambiar de página, al volver a la pestaña y, mientras se publica, cada pocos
 * segundos. Primero pone al día la publicación en curso (eso es del sistema, no de la persona) y luego
 * da la vista de quien ve la pantalla: en "Ver como", la de la persona vista.
 */
export async function GET() {
  const member = await getCurrentMember();
  if (!member) return Response.json({ error: 'Sin sesión' }, { status: 401, headers: NO_STORE });
  await refreshPublication(db, getPublisher());
  return Response.json(await getPublishView(db, member, getPhotoStorage()), { headers: NO_STORE });
}
