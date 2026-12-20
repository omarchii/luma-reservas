import { afterEach, describe, expect, it, vi } from 'vitest';

/* El reloj de pagos arranca junto al de reservas, con su propio try: si falla, el servidor y los demás relojes siguen. */
const h = vi.hoisted(() => ({
  reservas: vi.fn(() => true),
  pagos: vi.fn((): boolean => {
    throw new Error('sin base');
  }),
  envios: vi.fn(),
}));
vi.mock('@/lib/env-check', () => ({ checkEnvOrExit: vi.fn() }));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/booking/clock', () => ({ startBookingClock: h.reservas }));
vi.mock('@/lib/pagos/reloj', () => ({ startPagosClock: h.pagos }));
vi.mock('@/lib/avisos/ciclo', () => ({ deliveryDepsFromEnv: vi.fn(() => ({})), startDeliveryLoop: h.envios }));
import { register } from '@/instrumentation';

const servidor = (reloj: string) => {
  vi.stubEnv('NEXT_RUNTIME', 'nodejs');
  vi.stubEnv('NEXT_PHASE', '');
  vi.stubEnv('LIMPIEZA', '');
  vi.stubEnv('RELOJ', reloj);
};
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('el arranque del reloj de pagos', () => {
  it('con su propio try: si falla, el reloj de reservas y los envíos de avisos arrancan igual', async () => {
    servidor('1');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await register();
    expect(h.reservas).toHaveBeenCalledTimes(1);
    expect(h.pagos).toHaveBeenCalledTimes(1);
    expect(h.envios).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('[pagos] no se pudo arrancar el reloj de pagos', expect.any(Error));
  });

  it('sin RELOJ y fuera de producción no arranca', async () => {
    servidor('');
    await register();
    expect(h.pagos).not.toHaveBeenCalled();
  });
});
