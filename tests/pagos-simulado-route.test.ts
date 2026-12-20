import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const accion = vi.hoisted(() => vi.fn());
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/pagos/simulado', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/pagos/simulado')>()), accionSimulada: accion }));

import { POST } from '@/app/api/pagos/simulado/[ref]/route';
import { AccionSimuladaError } from '@/lib/pagos/simulado';

const LLAVE = 'k'.repeat(32);
const llamar = (ref: string, body: string) => POST(new Request(`http://x/api/pagos/simulado/${ref}`, { method: 'POST', body }), { params: Promise.resolve({ ref }) });

beforeEach(() => {
  accion.mockReset();
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', LLAVE);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('POST /api/pagos/simulado/[ref]', () => {
  it('en producción no existe, aunque el simulado esté permitido y prendido (I9)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
    vi.stubEnv('PAGOS_SIMULADO_PERMITIR', '1');
    expect((await llamar('sim-tarjeta-x', '{"accion":"pagar"}')).status).toBe(404);
    // El 404 va antes de leer el cuerpo: uno que no sirve tampoco da 400.
    expect((await llamar('sim-tarjeta-x', 'no es json')).status).toBe(404);
    expect(accion).not.toHaveBeenCalled();
  });

  it('con el simulado apagado (sin su llave) no existe', async () => {
    vi.stubEnv('PAGOS_SIMULADO_LLAVE', '');
    expect((await llamar('sim-tarjeta-x', '{"accion":"pagar"}')).status).toBe(404);
    expect((await llamar('sim-tarjeta-x', 'no es json')).status).toBe(404);
    expect(accion).not.toHaveBeenCalled();
  });

  it.each([
    'no es json',
    '{"accion":"regalar"}',
    '{}',
    '{"accion":"otro_monto","montoCents":-5}',
    '{"accion":"otro_monto","montoCents":1.5}',
    '{"accion":"otro_monto","montoCents":"100"}',
    '{"accion":"rechazar","motivo":"robada"}',
    '{"accion":"pagar","motivo":"fondos"}',
  ])(
    'un cuerpo que no sirve (%s): 400 y no hace nada',
    async (body) => {
      expect((await llamar('sim-tarjeta-x', body)).status).toBe(400);
      expect(accion).not.toHaveBeenCalled();
    },
  );

  it('un cuerpo muy grande: 413', async () => {
    expect((await llamar('sim-tarjeta-x', JSON.stringify({ accion: 'pagar', relleno: 'x'.repeat(2000) }))).status).toBe(413);
    expect(accion).not.toHaveBeenCalled();
  });

  it('el tope se mide en bytes, no en letras: 600 eñes son 1200 bytes (413)', async () => {
    expect((await llamar('sim-tarjeta-x', JSON.stringify({ accion: 'pagar', relleno: 'ñ'.repeat(600) }))).status).toBe(413);
    expect(accion).not.toHaveBeenCalled();
  });

  it('con content-length de más, 413 sin leer el cuerpo', async () => {
    const req = new Request('http://x/api/pagos/simulado/sim-tarjeta-x', { method: 'POST', body: '{"accion":"pagar"}', headers: { 'content-length': '5000' } });
    const leer = vi.spyOn(req, 'text');
    expect((await POST(req, { params: Promise.resolve({ ref: 'sim-tarjeta-x' }) })).status).toBe(413);
    expect(leer).not.toHaveBeenCalled();
    expect(accion).not.toHaveBeenCalled();
  });

  it('hace la acción y manda sus avisos por la ruta de la pasarela, en la misma dirección', async () => {
    accion.mockResolvedValue({ avisos: [200] });
    const res = await llamar('sim-tarjeta-abc', '{"accion":"otro_monto","montoCents":5000}');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ avisos: [200] });
    const [, input, enviar, now] = accion.mock.calls[0] as [unknown, unknown, (c: string, h: Headers) => Promise<number>, unknown];
    expect(input).toEqual({ ref: 'sim-tarjeta-abc', accion: 'otro_monto', montoCents: 5000 });
    expect(now).toBeInstanceOf(Date);
    const fetchFalso = vi.fn<(url: URL | string, init?: RequestInit) => Promise<Response>>(async () => new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchFalso);
    const encabezados = new Headers({ 'x-simulado-firma': 'f' });
    expect(await enviar('{"id":"e"}', encabezados)).toBe(202);
    const [url, init] = fetchFalso.mock.calls[0];
    expect(String(url)).toBe('http://x/api/pagos/aviso/simulado');
    expect(init).toMatchObject({ method: 'POST', body: '{"id":"e"}', headers: encabezados });
  });

  it('sin montoCents ni motivo no los manda; con motivo, lo pasa (P7)', async () => {
    accion.mockResolvedValue({ avisos: [200] });
    await llamar('sim-tarjeta-abc', '{"accion":"pagar"}');
    expect(accion.mock.calls[0][1]).toEqual({ ref: 'sim-tarjeta-abc', accion: 'pagar' });
    await llamar('sim-tarjeta-abc', '{"accion":"rechazar_intento","motivo":"verificacion"}');
    expect(accion.mock.calls[1][1]).toEqual({ ref: 'sim-tarjeta-abc', accion: 'rechazar_intento', motivo: 'verificacion' });
  });

  it('una referencia que el simulado no tiene: 404; una acción que no va con ella: 409', async () => {
    accion.mockRejectedValueOnce(new AccionSimuladaError('El simulado no tiene «x»', 404));
    expect((await llamar('x', '{"accion":"pagar"}')).status).toBe(404);
    accion.mockRejectedValueOnce(new AccionSimuladaError('«reembolso_hecho» no va con un cobro', 409));
    const res = await llamar('sim-tarjeta-abc', '{"accion":"reembolso_hecho"}');
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: '«reembolso_hecho» no va con un cobro' });
  });
});
