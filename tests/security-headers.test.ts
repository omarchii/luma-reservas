import { modifyRouteRegex } from 'next/dist/lib/redirect-status';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';
import { esRutaDeCompra, securityHeaders } from '@/lib/security-headers';

const get = (h: { key: string; value: string }[], k: string) => h.find((x) => x.key === k)?.value;

describe('cabeceras de seguridad', () => {
  it('producción: CSP sin eval, con las fotos de R2', () => {
    const h = securityHeaders({ NODE_ENV: 'production', R2_PUBLIC_URL: 'https://fotos.lumapilates.mx/' });
    const csp = get(h, 'Content-Security-Policy')!;
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("img-src 'self' data: blob: https://fotos.lumapilates.mx");
    expect(csp).not.toContain('unsafe-eval');
    expect(get(h, 'X-Frame-Options')).toBe('DENY');
    expect(get(h, 'X-Content-Type-Options')).toBe('nosniff');
    expect(get(h, 'Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  });
  it('desarrollo: permite eval (lo usa next dev)', () => {
    expect(get(securityHeaders({ NODE_ENV: 'development' }), 'Content-Security-Policy')).toContain("'unsafe-eval'");
  });
});

/** La CSP de antes del 3b (src/lib/security-headers.ts en 98408e52), copiada letra por letra: fuera de la compra no cambia. */
function HOY_COPIA(env: Record<string, string | undefined>) {
  const fotos = env.R2_PUBLIC_URL ? ` ${env.R2_PUBLIC_URL.replace(/\/$/, '')}` : '';
  const dev = env.NODE_ENV !== 'production';
  return [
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
}

const HOY = (env: Record<string, string | undefined>) => get(securityHeaders(env), 'Content-Security-Policy');
const PASARELA = { script: ['https://js.pasarela.test'], frame: ['https://pay.pasarela.test'], connect: ['https://api.pasarela.test'], img: ['https://img.pasarela.test'], form: ['https://pay.pasarela.test'] };

describe('la CSP fuera de la compra no cambia (spec 3b, §11.5)', () => {
  it.each([{ NODE_ENV: 'production' }, { NODE_ENV: 'development' }, { NODE_ENV: 'production', R2_PUBLIC_URL: 'https://fotos.test/' }])('letra por letra, %o', (env) => {
    expect(HOY(env)).toBe(HOY_COPIA(env));
  });
  it('con orígenes vacíos, la de compra es la misma que la de siempre', () => {
    const vacia = { script: [], frame: [], connect: [], img: [], form: [] };
    expect(get(securityHeaders({ NODE_ENV: 'production' }, { pasarela: vacia }), 'Content-Security-Policy')).toBe(HOY({ NODE_ENV: 'production' }));
  });
});

describe('la CSP de compra', () => {
  const csp = get(securityHeaders({ NODE_ENV: 'production' }, { pasarela: PASARELA }), 'Content-Security-Policy')!;
  const dir = (n: string) => csp.split('; ').find((d) => d.startsWith(`${n} `));
  it('abre cada directiva solo con lo suyo', () => {
    expect(dir('script-src')).toBe("script-src 'self' 'unsafe-inline' https://js.pasarela.test");
    expect(dir('frame-src')).toBe("frame-src 'self' https://pay.pasarela.test");
    expect(dir('connect-src')).toBe("connect-src 'self' https://api.pasarela.test");
    expect(dir('img-src')).toBe("img-src 'self' data: blob: https://img.pasarela.test");
    expect(dir('form-action')).toBe("form-action 'self' https://pay.pasarela.test");
  });
  it("sigue con frame-ancestors 'none' y X-Frame-Options DENY", () => {
    expect(dir('frame-ancestors')).toBe("frame-ancestors 'none'");
    expect(get(securityHeaders({ NODE_ENV: 'production' }, { pasarela: PASARELA }), 'X-Frame-Options')).toBe('DENY');
  });
  it('un origen que no es https://host se rechaza', () => {
    expect(() => securityHeaders({}, { pasarela: { ...PASARELA, script: ["https://x.test 'unsafe-eval'"] } })).toThrow();
    expect(() => securityHeaders({}, { pasarela: { ...PASARELA, connect: ['http://api.pasarela.test'] } })).toThrow();
    expect(() => securityHeaders({}, { pasarela: { ...PASARELA, frame: ['https://*.pasarela.test'] } })).toThrow();
    expect(() => securityHeaders({}, { pasarela: { ...PASARELA, img: ['https://img.pasarela.test/'] } })).toThrow();
    expect(() => securityHeaders({}, { pasarela: { ...PASARELA, form: ['https://pay.pasarela.test;script-src *'] } })).toThrow();
  });
});

/** Cómo compara Next 16 cada regla de `headers()` (server/lib/router-utils/filesystem.js, buildCustomRoute). */
const casadores = async () =>
  (await nextConfig.headers!())
    .filter((r) => r.headers.some((h) => h.key === 'Content-Security-Policy'))
    .map((r) => getPathMatch(r.source, { strict: true, removeUnnamedParams: true, regexModifier: (s) => modifyRouteRegex(s) }));

describe('next.config: la CSP de siempre va en todo menos en la compra, y el proxy cubre lo que falta', () => {
  it('cada ruta que el config deja sin CSP, el proxy la toma como de compra', async () => {
    const casa = await casadores();
    for (const p of ['/', '/panel', '/compra', '/compra/abc', '/COMPRA/abc', '/alumna/compra/abc', '/%63ompra/abc', '/%2563ompra/abc', '/compras', '/comprar', '/cuenta/pagos', '/api/salud']) {
      const config = casa.some((m) => m(p) !== false);
      expect(config || esRutaDeCompra(p), p).toBe(true);
    }
    expect(casa.some((m) => m('/compra/abc') !== false)).toBe(false);
    expect(casa.some((m) => m('/compras') !== false)).toBe(true);
  });
  it('/%2563ompra/abc (codificada dos veces) la cubre next.config, no el proxy (revisión, hallazgo 38)', async () => {
    // Una sola decodificación da `/%63ompra/abc`, que no es la compra: el proxy no la toma y el config sí le pone la CSP
    // de siempre. La e2e (tests/e2e/compra-csp.spec.ts) confirma que sale exactamente una.
    const casa = await casadores();
    expect(esRutaDeCompra('/%2563ompra/abc')).toBe(false);
    expect(casa.some((m) => m('/%2563ompra/abc') !== false)).toBe(true);
  });
  it('las demás cabeceras siguen en todas las rutas, también en la compra', async () => {
    const reglas = await nextConfig.headers!();
    const todas = reglas.find((r) => r.source === '/:path*')!;
    expect(todas.headers.map((h) => h.key)).toEqual(['X-Frame-Options', 'X-Content-Type-Options', 'Referrer-Policy']);
  });
});
