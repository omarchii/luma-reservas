import { describe, expect, it, vi } from 'vitest';
import { routeFor } from '@/lib/alumna/host';

/* La ruta del aviso (spec del dinero, §7): pasa el cuerpo tal cual a recibirAviso, corta lo enorme, y solo existe por la dirección del panel. */
type Recibir = (db: unknown, input: { proveedor: string; cuerpo: string; encabezados: Headers }, now: Date) => Promise<{ status: 200 | 400 | 404 | 500 }>;
const h = vi.hoisted(() => ({ recibirAviso: vi.fn<Recibir>(async () => ({ status: 200 })) }));
vi.mock('@/db', () => ({ db: { soy: 'la base' } }));
vi.mock('@/lib/pagos/aviso', () => ({ recibirAviso: h.recibirAviso }));
import { POST } from '@/app/api/pagos/aviso/[proveedor]/route';

const llamar = (body: string, headers: Record<string, string> = {}) =>
  POST(new Request('http://localhost:3000/api/pagos/aviso/simulado', { method: 'POST', body, headers }), { params: Promise.resolve({ proveedor: 'simulado' }) });

describe('POST /api/pagos/aviso/[proveedor]', () => {
  it('pasa el cuerpo tal cual, los encabezados y la pasarela; responde su estado, sin cuerpo', async () => {
    h.recibirAviso.mockResolvedValueOnce({ status: 400 });
    const r = await llamar('{"id":"ev-1"}', { 'x-firma': 'abc' });
    expect(r.status).toBe(400);
    expect(await r.text()).toBe('');
    const [base, input, now] = h.recibirAviso.mock.calls[0];
    expect(base).toEqual({ soy: 'la base' });
    expect(input).toMatchObject({ proveedor: 'simulado', cuerpo: '{"id":"ev-1"}' });
    expect(input.encabezados.get('x-firma')).toBe('abc');
    expect(now).toBeInstanceOf(Date);
  });

  it('un cuerpo de más de 256 KiB: 413, sin llamar al aviso', async () => {
    h.recibirAviso.mockClear();
    expect((await llamar('x'.repeat(256 * 1024 + 1))).status).toBe(413);
    expect(h.recibirAviso).not.toHaveBeenCalled();
  });
});

describe('por qué dirección llega (src/proxy.ts con routeFor)', () => {
  it('por la del panel pasa sin sesión; por la de la alumna no existe', () => {
    expect(routeFor(false, '/api/pagos/aviso/simulado')).toEqual({ kind: 'pass' });
    expect(routeFor(true, '/api/pagos/aviso/simulado')).toEqual({ kind: 'not-found' });
  });
});
