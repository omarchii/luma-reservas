import { afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ enviar: vi.fn(async () => {}), reservas: vi.fn(() => { throw new Error('sin base'); }) }));
vi.mock('@/db', async (original) => ({ ...(await original<typeof import('@/db')>()), db: { transaction: () => Promise.reject(new Error('sin base')) } }));
vi.mock('@/lib/email', () => ({ sendEmail: h.enviar }));
vi.mock('@/lib/booking/clock', () => ({ startBookingClock: h.reservas }));
vi.mock('@/lib/pagos/reloj', () => ({ startPagosClock: vi.fn() }));
vi.mock('@/lib/avisos/ciclo', () => ({ deliveryDepsFromEnv: vi.fn(() => ({})), startDeliveryLoop: vi.fn() }));
import { onRequestError, register } from '@/instrumentation';
import { olvidarCuenta } from '@/lib/alertas/cuenta';
import { darVuelta, quitarAlertas } from '@/lib/alertas/enganche';
import { checkEnv } from '@/lib/env-check';

const servidor = (extra: Record<string, string>) => {
  for (const [k, v] of Object.entries({ NEXT_RUNTIME: 'nodejs', NEXT_PHASE: '', LIMPIEZA: '', RELOJ: '', ALERTAS_CORREO: '', ...extra })) vi.stubEnv(k, v);
};
const pide = (err: unknown) =>
  onRequestError(
    err,
    { path: '/panel/alumnas/123?correo=ana@correo.com', method: 'GET', headers: { cookie: 'sesion=secreta' } },
    { routerKind: 'App Router', routePath: '/panel/alumnas/[id]', routeType: 'render', renderSource: 'react-server-components', revalidateReason: undefined, renderType: 'dynamic' } as never,
  );
afterEach(() => {
  quitarAlertas();
  olvidarCuenta();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  h.enviar.mockClear();
});

describe('el arranque', () => {
  it('sin ALERTAS_CORREO arranca igual, lo dice una vez y no toca console.error', async () => {
    servidor({});
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const antes = console.error;
    await register();
    expect(console.error).toBe(antes);
    expect(log.mock.calls.filter(([t]) => String(t).includes('ALERTAS_CORREO'))).toHaveLength(1);
    pide(new Error('x'));
    await darVuelta();
    expect(h.enviar).not.toHaveBeenCalled();
  });
  it('con ella avisa de un reloj que no arrancó y de una petición que falló', async () => {
    servidor({ ALERTAS_CORREO: ' dev@ejemplo.mx ', RELOJ: '1' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await register();
    expect(pide(new Error('de Ana'))).toBeUndefined(); // Next espera lo que devuelva: nada que esperar
    await vi.waitFor(async () => {
      await darVuelta();
      expect(h.enviar).toHaveBeenCalled();
    });
    const correo = JSON.stringify(h.enviar.mock.calls);
    expect(correo).toContain('dev@ejemplo.mx');
    expect(correo).toContain('reloj');
    expect(correo).not.toMatch(/ana@correo|de Ana|secreta/);
  });
});

describe('ALERTAS_CORREO en checkEnv', () => {
  it('es opcional', () => {
    expect(() => checkEnv({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => checkEnv({ NODE_ENV: 'development', ALERTAS_CORREO: '' })).not.toThrow();
    expect(() => checkEnv({ NODE_ENV: 'development', ALERTAS_CORREO: 'dev@ejemplo.mx' })).not.toThrow();
  });
  it.each(['dev', 'dev@ejemplo', 'a@b.mx, c@d.mx', 'Dev <dev@ejemplo.mx>'])('«%s» no arranca, y el error no repite el valor', (valor) => {
    expect(() => checkEnv({ NODE_ENV: 'development', ALERTAS_CORREO: valor })).toThrow(/^ALERTAS_CORREO debe ser un solo correo/);
  });
});
