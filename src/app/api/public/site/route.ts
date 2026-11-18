import { db } from '@/db';
import { getPhotoStorage } from '@/lib/photos/storage';
import { publicSiteFor } from '@/lib/publish/public';
import { createRateLimiter } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const allow = createRateLimiter(60, 60_000);
const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * La lee la web en cada build. Sin sesión: solo trae lo que ya es público.
 * `?publicacion=N` la usa el build que disparó el botón Publicar; sin número, la última publicación lista.
 */
export async function GET(request: Request) {
  // Detrás del proxy de Railway la IP viene en x-forwarded-for (se revisa en 1D).
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (!allow(ip)) return Response.json({ error: 'Demasiadas consultas' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': '60' } });

  const url = new URL(request.url);
  const raw = url.searchParams.get('publicacion');
  if (raw !== null && !/^\d{1,9}$/.test(raw)) return Response.json({ error: 'Publicación no válida' }, { status: 400, headers: NO_STORE });
  const origin = process.env.BETTER_AUTH_URL || url.origin;
  const site = await publicSiteFor(db, getPhotoStorage(), origin, raw === null ? null : Number(raw));
  if (!site) return Response.json({ error: 'No hay publicación' }, { status: 404, headers: NO_STORE });
  return Response.json(site, { headers: raw === null ? { 'Cache-Control': 'public, max-age=60' } : NO_STORE });
}
