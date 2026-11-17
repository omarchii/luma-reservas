// Solo se aceptan rutas internas del panel (evita mandar a otra página).
export function safeNext(volver: string | undefined | null): string {
  if (!volver) return '/panel';
  if (volver.includes('\\') || volver.includes('://')) return '/panel';
  if (volver.startsWith('//')) return '/panel';
  if (volver === '/panel' || volver.startsWith('/panel/') || volver.startsWith('/panel?')) return volver;
  return '/panel';
}
