import { responder, saludRelojes } from '@/lib/alertas/salud';

export const dynamic = 'force-dynamic';

/** Para el vigilante de afuera (README, «Avisos de errores»). Railway no la usa para desplegar; esa es /api/salud. */
export async function GET() {
  return responder('/api/salud/relojes', await saludRelojes());
}
