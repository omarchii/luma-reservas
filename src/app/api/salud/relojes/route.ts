import { db } from '@/db';
import { relojesEncendidos, revisarRelojes } from '@/lib/alertas/relojes';
import { NO_STORE } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * Para el vigilante de afuera (README, «Avisos de errores»). Es pública: solo dice qué parte falla, sin horas ni detalles.
 * Railway no la usa para desplegar; esa es /api/salud.
 */
export async function GET() {
  const estado = await revisarRelojes(db, { ahora: new Date(), encendidos: relojesEncendidos(), arriba: process.uptime() * 1000 });
  // `warn` y no `error`: el vigilante ya avisa de esto; no hace falta otro correo.
  if (!estado.ok) console.warn(`[salud] /api/salud/relojes: ${estado.falla.join(', ')}`);
  return Response.json(estado, { status: estado.ok ? 200 : 503, headers: NO_STORE });
}
