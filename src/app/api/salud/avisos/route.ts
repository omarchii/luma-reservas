import { responder, saludAvisos } from '@/lib/alertas/salud';

export const dynamic = 'force-dynamic';

/** Para el vigilante de afuera (README, «Avisos de errores»): 503 si hay una falla que no se pudo avisar por correo. */
export async function GET() {
  return responder('/api/salud/avisos', await saludAvisos());
}
