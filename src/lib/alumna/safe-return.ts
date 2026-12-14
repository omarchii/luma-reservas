import { bajoRuta } from '@/lib/rutas';

/** Lo que no es una pantalla de la app a la que tenga sentido regresar. */
// Los archivos de la app instalable (manifiesto, service worker y «Sin conexión») tampoco son pantallas.
const CLOSED = ['/entrar', '/api', '/alumna', '/panel', '/_next', '/sw.js', '/manifest.webmanifest', '/sin-conexion'];

/** Una dirección cualquiera para resolver la ruta como lo haría el navegador. */
const BASE = 'http://x';

/**
 * A dónde regresar al terminar de entrar (`/entrar?volver=/clase/…`). Solo rutas de la propia app:
 * nada que mande a otro sitio. Lo demás lleva al horario.
 */
export function safeReturn(volver: unknown): string {
  // Una dirección repetida (?volver=/a&volver=/b) llega como lista: no es una dirección.
  if (typeof volver !== 'string' || !volver || !volver.startsWith('/') || volver.startsWith('//')) return '/';
  // El navegador borra tabuladores y saltos de línea: «/\t/otro.mx» acabaría en «//otro.mx». Sin espacios ni controles.
  if (volver.includes('\\') || volver.includes('://') || /[\s\u0000-\u001f\u007f]/.test(volver)) return '/';
  // La ruta resuelta, como la verá el navegador: «/./entrar» es «/entrar» y «/x/%2e%2e/api» es «/api».
  let u: URL;
  try {
    u = new URL(volver, BASE);
  } catch {
    return '/';
  }
  // Ya resuelta, «/..//otro.mx» queda en «//otro.mx»: mandaría a otro sitio.
  if (u.origin !== BASE || u.pathname.startsWith('//')) return '/';
  if (CLOSED.some((c) => bajoRuta(u.pathname, c))) return '/';
  return u.pathname + u.search + u.hash;
}
