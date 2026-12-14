// Solo se aceptan rutas internas del panel (evita mandar a otra página).
export function safeNext(volver: unknown): string {
  // Una dirección repetida (?volver=a&volver=b) llega como lista: no es una dirección (F9 de la revisión 5a).
  if (typeof volver !== 'string' || !volver) return '/panel';
  if (volver.includes('\\') || volver.includes('://')) return '/panel';
  if (volver.startsWith('//')) return '/panel';
  if (volver === '/panel' || volver.startsWith('/panel/') || volver.startsWith('/panel?')) return volver;
  return '/panel';
}
