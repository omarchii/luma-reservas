import { describe, expect, it } from 'vitest';
import { securityHeaders } from '@/lib/security-headers';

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
