/**
 * Cabeceras para todas las rutas. CSP básica, sin nonces, porque Next mete scripts en línea.
 * `img-src` incluye R2_PUBLIC_URL (las fotos) y blob: (la vista previa al recortar una foto).
 */
export function securityHeaders(env: Record<string, string | undefined> = process.env) {
  const fotos = env.R2_PUBLIC_URL ? ` ${env.R2_PUBLIC_URL.replace(/\/$/, '')}` : '';
  const dev = env.NODE_ENV !== 'production';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${fotos}`,
    "font-src 'self'",
    `connect-src 'self'${dev ? ' ws:' : ''}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  ];
}
