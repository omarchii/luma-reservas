/**
 * Dónde están los logos de los correos: el propio sistema, en public/correo.
 * Lee BETTER_AUTH_URL directo y no importa @/lib/auth: auth.ts importa este archivo y haría un ciclo.
 */
export function emailAssetsBase(env: Record<string, string | undefined> = process.env) {
  return `${(env.BETTER_AUTH_URL || 'http://localhost:3000').replace(/\/$/, '')}/correo`;
}
