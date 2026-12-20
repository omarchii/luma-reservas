/**
 * La dirección del propio sistema, para los enlaces de los correos. Sin la diagonal final.
 * Lee BETTER_AUTH_URL directo y no importa @/lib/auth: auth.ts importa este archivo y haría un ciclo.
 */
export function appBaseUrl(env: Record<string, string | undefined> = process.env) {
  return (env.BETTER_AUTH_URL || 'http://localhost:3000').replace(/\/$/, '');
}

/** Dónde están los logos de los correos: el propio sistema, en public/correo. */
export function emailAssetsBase(env: Record<string, string | undefined> = process.env) {
  return `${appBaseUrl(env)}/correo`;
}

/** La foto de una coach para los correos: JPG de 160 × 160 que sirve `src/app/correo/coach/[foto]/route.ts`. */
export function fotoCoachUrl(assetsBase: string, photoId: string) {
  return `${assetsBase.replace(/\/+$/, '')}/coach/${photoId}.jpg`;
}
