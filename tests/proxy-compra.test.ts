import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Conductores from '@/lib/pagos/conductores';
import { securityHeaders } from '@/lib/security-headers';
import { proxy } from '@/proxy';

const h = vi.hoisted(() => ({ origenes: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (o) => ({
  ...(await o<typeof Conductores>()),
  origenesParaCobrar: vi.fn(() => {
    if (h.origenes instanceof Error) throw h.origenes;
    return h.origenes;
  }),
}));
const ALUMNA = 'reservas.lumapilates.mx';
const pedir = (path: string, host = ALUMNA) => proxy(new NextRequest(`https://${host}${path}`, { headers: { 'x-forwarded-host': host } }));
const csp = (r: Response) => r.headers.get('content-security-policy');
const cerrada = () => securityHeaders(process.env)[0].value;
beforeEach(() => {
  vi.stubEnv('ALUMNA_HOST', ALUMNA);
  vi.stubEnv('NODE_ENV', 'production');
  h.origenes = { script: ['https://js.pasarela.test'], frame: [], connect: [], img: [], form: [] };
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('el proxy y la CSP de compra (spec 3b, §11.4)', () => {
  it('por la dirección de la alumna, /compra/… lleva la CSP abierta', () => {
    expect(csp(pedir('/compra/abc'))).toContain('https://js.pasarela.test');
    expect(csp(pedir('/compra/abc'))).toContain("frame-ancestors 'none'");
    expect(csp(pedir('/compra'))).toContain('https://js.pasarela.test');
  });
  it('/%63ompra/abc (codificada una vez) también es la compra: la abierta', () => {
    expect(csp(pedir('/%63ompra/abc'))).toContain('https://js.pasarela.test');
  });
  it('fuera de la compra, el proxy no pone CSP (la pone next.config)', () => {
    expect(csp(pedir('/cuenta'))).toBeNull();
    expect(csp(pedir('/compras'))).toBeNull();
    expect(csp(pedir('/panel', 'panel.test'))).toBeNull();
  });
  it.each([
    ['/compra/abc', 'panel.test'],
    ['/alumna/compra/abc', ALUMNA],
    ['/COMPRA/abc', ALUMNA],
  ])('%s por %s: la cerrada, nunca sin CSP', (path, host) => {
    expect(csp(pedir(path, host))).toBe(cerrada());
  });
  it('/%2563ompra/abc por la alumna: el proxy no pone CSP (no es la compra; la de siempre la pone next.config)', () => {
    expect(csp(pedir('/%2563ompra/abc'))).toBeNull();
  });
  it('una ruta de compra que no se puede decodificar: la cerrada, sin lanzar', () => {
    expect(csp(pedir('/compra/%E0%A4%A'))).toBe(cerrada());
  });
  it('sin cobro en línea (origenesParaCobrar da null): la cerrada', () => {
    h.origenes = null;
    expect(csp(pedir('/compra/abc'))).toBe(cerrada());
  });
  it('si leer los orígenes falla, la cerrada', () => {
    h.origenes = new Error('PAYMENTS_PROVIDER no válido');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(csp(pedir('/compra/abc'))).toBe(cerrada());
  });
  it('un origen mal escrito no abre nada: la cerrada', () => {
    h.origenes = { script: ["https://x.test 'unsafe-eval'"], frame: [], connect: [], img: [], form: [] };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(csp(pedir('/compra/abc'))).toBe(cerrada());
  });
  it('la compra sigue reescrita a la página de la alumna, con la ruta que pidió', () => {
    const r = pedir('/compra/abc?x=1');
    expect(r.headers.get('x-middleware-rewrite')).toContain('/alumna/compra/abc');
  });
});

describe('origenesParaCobrar (la de verdad, sin el mock)', () => {
  const real = () => vi.importActual<typeof Conductores>('@/lib/pagos/conductores');
  const LLAVE = 'x'.repeat(32);
  it('sin PAYMENTS_PROVIDER: null (no se cobra en línea)', async () => {
    expect((await real()).origenesParaCobrar({ NODE_ENV: 'production' })).toBeNull();
  });
  it('con el simulado: las cinco listas vacías, sin tocar la base', async () => {
    const env = { NODE_ENV: 'development', PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE, BETTER_AUTH_URL: 'http://localhost:3000' };
    expect((await real()).origenesParaCobrar(env)).toEqual({ script: [], frame: [], connect: [], img: [], form: [] });
  });
  it('con las variables mal: lanza (el proxy pone la cerrada)', async () => {
    const { origenesParaCobrar } = await real();
    expect(() => origenesParaCobrar({ NODE_ENV: 'production', PAYMENTS_PROVIDER: 'otra' })).toThrow();
  });
});
