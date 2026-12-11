import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALUMNA_PATH_HEADER } from '@/lib/alumna/host';
import { proxy } from '@/proxy';

/** Con NextResponse.rewrite(url, { request: { headers } }), Next deja los encabezados de la petición en x-middleware-request-*. */
const PASADO = `x-middleware-request-${ALUMNA_PATH_HEADER}`;

function pedir(host: string, path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`https://${host}${path}`, { headers: { 'x-forwarded-host': host, ...headers } });
}

describe('el proxy y la ruta que pidió la alumna', () => {
  beforeEach(() => {
    vi.stubEnv('ALUMNA_HOST', 'reservas.lumapilates.mx');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('por la dirección de la alumna pasa la ruta pedida, con su búsqueda', () => {
    const res = proxy(pedir('reservas.lumapilates.mx', '/clase/abc?dia=2026-12-03'));
    expect(res.headers.get(PASADO)).toBe('/clase/abc?dia=2026-12-03');
  });

  it('pisa el encabezado que mande el navegador', () => {
    const res = proxy(pedir('reservas.lumapilates.mx', '/clase/abc', { [ALUMNA_PATH_HEADER]: '//otro.mx' }));
    expect(res.headers.get(PASADO)).toBe('/clase/abc');
  });

  it('lo pisa aunque venga en mayúsculas o repetido', () => {
    const req = pedir('reservas.lumapilates.mx', '/clase/abc', { 'X-Alumna-Ruta': '/entrar' });
    req.headers.append('x-alumna-ruta', '//otro.mx');
    const res = proxy(req);
    expect(res.headers.get(PASADO)).toBe('/clase/abc');
  });

  it('en la raíz pasa «/»', () => {
    expect(proxy(pedir('reservas.lumapilates.mx', '/')).headers.get(PASADO)).toBe('/');
  });

  // Una ruta sin página: Next pinta src/app/not-found.tsx, que elige la de cada lado por la dirección (D-60).
  it('lo que no existe por una dirección va a una ruta sin página', () => {
    const va = (host: string, path: string) => new URL(proxy(pedir(host, path)).headers.get('x-middleware-rewrite')!).pathname;
    expect(va('reservas.lumapilates.mx', '/panel')).toBe('/_no-existe');
    expect(va('reservas.lumapilates.mx', '/alumna/entrar')).toBe('/_no-existe');
    expect(va('panel.lumapilates.mx', '/alumna/entrar')).toBe('/_no-existe');
  });

  it('por la dirección del panel no se pone', () => {
    const res = proxy(pedir('panel.lumapilates.mx', '/', { [ALUMNA_PATH_HEADER]: '/clase/abc' }));
    expect(res.headers.get(PASADO)).toBeNull();
  });
});
