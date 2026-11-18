import { db } from '@/db';
import { clientIp } from '@/lib/client-ip';
import { NO_CACHE, NO_STORE } from '@/lib/http';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getPublisher } from '@/lib/publish/providers';
import { publicSiteFor } from '@/lib/publish/public';
import { refreshPublication } from '@/lib/publish/service';
import { createRateLimiter } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const allow = createRateLimiter(60, 60_000);

/**
 * La lee la web en cada build. Sin sesión: solo trae lo que ya es público.
 * `?publicacion=N` la usa el build que disparó el botón Publicar; sin número, la última publicación lista.
 */
export async function GET(request: Request) {
  const ip = clientIp(request);
  if (!allow(ip)) return Response.json({ error: 'Demasiadas consultas' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': '60' } });

  const url = new URL(request.url);
  const raw = url.searchParams.get('publicacion');
  if (raw !== null && !/^\d{1,9}$/.test(raw)) return Response.json({ error: 'Publicación no válida' }, { status: 400, headers: NO_STORE });
  // Sin número, antes de entregar se pone al día la publicación en curso: si una publicación ya terminó pero
  // nadie del panel preguntó, seguiría "publicando" y un build en espera desplegaría la copia anterior.
  if (raw === null) {
    try {
      await refreshPublication(db, getPublisher());
    } catch (err) {
      console.error('[publicar] no se pudo poner al día la publicación antes de entregar la copia', err);
    }
  }
  try {
    const origin = process.env.BETTER_AUTH_URL || url.origin;
    const site = await publicSiteFor(db, getPhotoStorage(), origin, raw === null ? null : Number(raw));
    if (!site) return Response.json({ error: 'No hay publicación' }, { status: 404, headers: NO_STORE });
    return Response.json(site, { headers: raw === null ? NO_CACHE : NO_STORE });
  } catch (err) {
    console.error('[puerta] no se pudo armar la copia pública', err);
    return Response.json({ error: 'No se pudo leer la página' }, { status: 500, headers: NO_STORE });
  }
}
