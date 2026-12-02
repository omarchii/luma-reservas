import { isIP } from 'node:net';

/**
 * Railway pone la IP de quien se conecta en X-Real-IP (docs.railway.com, public networking › specs and limits).
 * X-Forwarded-For no se usa: su primer valor lo puede escribir cualquiera. Por eso app.lumapilates.mx
 * va sin la nube naranja de Cloudflare: con ella, X-Real-IP sería la de Cloudflare.
 */
export const IP_HEADER = 'x-real-ip';

let avisado = false;

/** Solo para pruebas: permite que el aviso vuelva a salir. */
export function resetIpWarningForTests() {
  avisado = false;
}

/** IP real, o "local" si no hay (en la computadora no pasa por el proxy). Desde una acción de servidor, con sus encabezados. */
export function clientIpFrom(headers: Headers): string {
  const v = headers.get(IP_HEADER)?.trim();
  if (v && isIP(v)) return v;
  if (process.env.NODE_ENV === 'production' && !avisado) {
    avisado = true;
    console.warn(
      '[ip] Una petición llegó sin X-Real-IP: los límites de intentos se comparten entre todas las personas. Revisa que app.lumapilates.mx vaya sin la nube naranja de Cloudflare.',
    );
  }
  return 'local';
}

/** IP real de una petición, o "local" si no hay. */
export function clientIp(request: Request): string {
  return clientIpFrom(request.headers);
}
