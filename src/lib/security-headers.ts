import type { OrigenesPasarela } from '@/lib/pagos/tipos';

/** Las rutas de compra, ya decodificadas (spec 3b, §11.4): `/compra/…` por la alumna y `/alumna/compra/…` por dentro. */
export const RUTA_COMPRA = /^\/(?:alumna\/)?compra(?:\/|$)/;

/** La misma, sin distinguir mayúsculas; armada una vez (sin `g`: `test` no guarda estado entre peticiones). */
const RUTA_COMPRA_I = new RegExp(RUTA_COMPRA.source, 'i');

/**
 * Lo que el proxy cubre: sin distinguir mayúsculas y probando también la ruta decodificada una vez, porque next.config
 * compara la ruta sin decodificar y sin distinguir mayúsculas (`/%63ompra` o `/COMPRA` se le escaparían). Con eso, toda
 * ruta que next.config deja sin CSP la toma el proxy (tests/security-headers.test.ts).
 */
export function esRutaDeCompra(pathname: string): boolean {
  if (RUTA_COMPRA_I.test(pathname)) return true;
  try {
    return RUTA_COMPRA_I.test(decodeURIComponent(pathname));
  } catch {
    return true; // una ruta mal escrita: el proxy le pone la cerrada
  }
}

/**
 * De dónde viene la foto de una alumna que entró con Google (`picture`). Es el único dominio que enseña su documentación
 * (developers.google.com/identity/gsi/web/reference/js-reference, leída el 2026-12-28), y solo en sus ejemplos: no lo
 * garantiza. Si un día llega de otro, sale la inicial (kit/avatar.tsx).
 */
export const FOTOS_GOOGLE = 'https://lh3.googleusercontent.com';

/** Un origen completo y nada más (`https://pay.conekta.com`): sin comodines, rutas, comillas ni `;` que abran otra cosa. */
const ORIGEN = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i;
const mas = (lista: string[]) => {
  for (const o of lista) if (!ORIGEN.test(o)) throw new Error(`Origen de pasarela no válido: ${o}`);
  return lista.length ? ` ${lista.join(' ')}` : '';
};

/**
 * Cabeceras para todas las rutas. CSP básica, sin nonces, porque Next mete scripts en línea.
 * `img-src` incluye R2_PUBLIC_URL (las fotos) y blob: (la vista previa al recortar una foto).
 * Con `pasarela` (solo la compra, la pone src/proxy.ts), cada directiva suma los orígenes que declara el conductor
 * (spec 3b, §11.4); `frame-ancestors 'none'` no cambia (§11.5). Sin ella, o con sus cinco listas vacías, la de siempre,
 * letra por letra. Un origen mal escrito lanza: quien llama pone la cerrada.
 * Con `fotosDeAlumnas` (solo el panel, la pone src/proxy.ts), `img-src` suma FOTOS_GOOGLE y nada más.
 */
export function securityHeaders(env: Record<string, string | undefined> = process.env, opts: { pasarela?: OrigenesPasarela; fotosDeAlumnas?: boolean } = {}) {
  const fotos = env.R2_PUBLIC_URL ? ` ${env.R2_PUBLIC_URL.replace(/\/$/, '')}` : '';
  const dev = env.NODE_ENV !== 'production';
  const p = opts.pasarela ?? { script: [], frame: [], connect: [], img: [], form: [] };
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}${mas(p.script)}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${fotos}${opts.fotosDeAlumnas ? ` ${FOTOS_GOOGLE}` : ''}${mas(p.img)}`,
    "font-src 'self'",
    `connect-src 'self'${dev ? ' ws:' : ''}${mas(p.connect)}`,
    ...(p.frame.length ? [`frame-src 'self'${mas(p.frame)}`] : []),
    "frame-ancestors 'none'",
    "base-uri 'self'",
    `form-action 'self'${mas(p.form)}`,
    "object-src 'none'",
  ].join('; ');
  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  ];
}
