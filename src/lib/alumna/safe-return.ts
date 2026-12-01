/** Lo que no es una pantalla de la app a la que tenga sentido regresar. */
const CLOSED = ['/entrar', '/api', '/alumna', '/panel', '/_next'];

/**
 * A dónde regresar al terminar de entrar (`/entrar?volver=/clase/…`). Solo rutas de la propia app:
 * nada que mande a otro sitio. Lo demás lleva al horario.
 */
export function safeReturn(volver: string | undefined | null): string {
  if (!volver || !volver.startsWith('/') || volver.startsWith('//')) return '/';
  // El navegador borra tabuladores y saltos de línea: «/\t/otro.mx» acabaría en «//otro.mx». Sin espacios ni controles.
  if (volver.includes('\\') || volver.includes('://') || /[\s\u0000-\u001f\u007f]/.test(volver)) return '/';
  const path = volver.split(/[?#]/)[0];
  if (CLOSED.some((c) => path === c || path.startsWith(`${c}/`))) return '/';
  return volver;
}
