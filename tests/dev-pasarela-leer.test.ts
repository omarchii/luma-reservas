import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cargoSimulado } from '@/app/dev/pasarela/[ref]/leer';
import { nuevoPagoPendienteTx } from '@/lib/pagos/cobrar';
import { conductorSimulado } from '@/lib/pagos/simulado';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { ventaAbiertaDePrueba } from './helpers/dinero';

const NOW = at('2026-12-16', '10:00');

// nuevoPagoPendienteTx arma el conductor con las variables del proceso: el simulado, con una llave inventada solo aquí.
beforeEach(() => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
});
afterEach(() => vi.unstubAllEnvs());

// E6: la página de prueba del simulado lee el cargo por su referencia, con el estado de su pago o reembolso.
describe('la página de prueba del simulado: lo que lee', () => {
  it('un cobro: su referencia, su monto, su pago y el estado del pago', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const studentId = await makeStudent(db);
    const { saleId } = await ventaAbiertaDePrueba(db, { studentId, typeKey: '12', minutos: 30, now: NOW });
    const { paymentId } = await db.transaction((tx) => nuevoPagoPendienteTx(tx, { saleId, method: 'en_linea', proveedor: 'simulado' }, NOW));
    const cobro = await conductorSimulado(db, { llave: 'k'.repeat(32), base: 'http://localhost:3181' }).crearCobro({
      pagoId: paymentId,
      montoCents: 210000,
      alumna: null,
      descripcion: '12 clases',
      vence: new Date(NOW.getTime() + 30 * 60_000),
      forma: 'tarjeta',
      volverA: `http://reservas.localhost:3000/compra/${saleId}`,
    });

    const cargo = await cargoSimulado(db, cobro.referencia);

    expect(cargo).toMatchObject({
      ref: cobro.referencia,
      kind: 'cobro',
      amountCents: 210000,
      paymentId,
      estadoPago: 'pendiente',
      refundId: null,
      estadoReembolso: null,
    });
    expect(typeof cargo?.status).toBe('string');
  });

  it('una referencia que no existe: null', async () => {
    const db = await createTestDb();
    expect(await cargoSimulado(db, 'sim_no_existe')).toBeNull();
  });
});
