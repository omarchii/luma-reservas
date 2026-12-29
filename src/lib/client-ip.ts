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
      '[ip] Una petición llegó sin X-Real-IP: los límites de intentos se comparten entre todas las personas. Revisa que app.lumapilates.mx y reservas.lumapilates.mx vayan sin la nube naranja de Cloudflare.',
    );
  }
  return 'local';
}

/** IP real de una petición, o "local" si no hay. */
export function clientIp(request: Request): string {
  return clientIpFrom(request.headers);
}

/**
 * La conexión de una IP, para contar por día: una IPv4 entera, o la red /64 de una IPv6 (un mismo aparato cambia de dirección
 * dentro de ella). null si no hay una IP que sirva («local»): no se cuenta a todas juntas como si fueran una.
 */
export function conexionDe(ip: string | null | undefined): string | null {
  const tipo = isIP(ip ?? '');
  if (!ip || !tipo) return null;
  if (tipo === 4) return ip;
  // La parte IPv4 del final (::ffff:187.1.1.1) se escribe como dos grupos.
  const v6 = ip.split('%')[0].replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) => `${(+a * 256 + +b).toString(16)}:${(+c * 256 + +d).toString(16)}`);
  const [izq, der] = v6.split('::').map((x) => (x ? x.split(':') : []));
  const grupos = [...izq, ...Array<string>(8 - izq.length - (der?.length ?? 0)).fill('0'), ...(der ?? [])].map((g) => parseInt(g, 16));
  if (grupos.slice(0, 5).every((g) => g === 0) && grupos[5] === 0xffff) return [grupos[6] >> 8, grupos[6] & 255, grupos[7] >> 8, grupos[7] & 255].join('.');
  return grupos.slice(0, 4).map((g) => g.toString(16)).join(':');
}
