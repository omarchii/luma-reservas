import { db } from '@/db';
import { NO_STORE } from '@/lib/http';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getPublisher } from '@/lib/publish/providers';
import { getPublishView, refreshPublication } from '@/lib/publish/service';
import { getPanelSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

/**
 * La consulta el panel al cambiar de página, al volver a la pestaña y, mientras se publica, cada pocos
 * segundos. Primero pone al día la publicación en curso (eso es del sistema, no de la persona) y luego
 * da la vista de quien ve la pantalla: en "Ver como", la de la persona vista, con Publicar apagado.
 */
export async function GET() {
  const session = await getPanelSession();
  const member = session ? (session.viewed ?? session.real) : null;
  if (!session || !member) return Response.json({ error: 'Sin sesión' }, { status: 401, headers: NO_STORE });
  try {
    await refreshPublication(db, getPublisher());
    return Response.json(await getPublishView(db, member, getPhotoStorage(), { readOnly: !!session.viewed }), { headers: NO_STORE });
  } catch (err) {
    console.error('[publicar] no se pudo armar el estado de la página', err);
    return Response.json({ error: 'No se pudo revisar tu página. Intenta de nuevo.' }, { status: 500, headers: NO_STORE });
  }
}
