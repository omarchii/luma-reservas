import { isIP } from 'node:net';

/**
 * Railway pone la IP de quien se conecta en X-Real-IP (docs.railway.com, public networking › specs and limits).
 * X-Forwarded-For no se usa: su primer valor lo puede escribir cualquiera. Por eso reservas.lumapilates.mx
 * va sin la nube naranja de Cloudflare: con ella, X-Real-IP sería la de Cloudflare.
 */
export const IP_HEADER = 'x-real-ip';

/** IP real, o "local" si no hay (en la computadora no pasa por el proxy). */
export function clientIp(request: Request): string {
  const v = request.headers.get(IP_HEADER)?.trim();
  return v && isIP(v) ? v : 'local';
}
