import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Tx } from '@/db';
import { payment, sale } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { nuevoPagoPendienteTx } from '@/lib/pagos/cobrar';
import { makeStudent, makeStudio } from '../helpers/booking';
import { ventaAbiertaDePrueba } from '../helpers/dinero';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => {
  vi.unstubAllEnvs();
  await ctx?.stop();
});

const { overlap } = overlapTools(() => ctx);

describe('cobrar en línea con dos a la vez (spec §9, carrera 22; B2)', () => {
  it('dos intentos de pago de la misma venta a la vez: pasan uno tras otro y queda un solo pendiente', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const { saleId } = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30 });
    const now = new Date();
    const intento = () => inBookingTx(ctx.newDb(), (tx) => nuevoPagoPendienteTx(tx, { saleId, method: 'en_linea', proveedor: 'simulado' }, now));
    const r = await overlap((tx) => tx.select({ id: sale.id }).from(sale).where(eq(sale.id, saleId)).for('update'), [intento, intento], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const [primero, segundo] = r.map((x) => (x.status === 'fulfilled' ? x.value : null));
    expect(primero?.anterior).toBeNull();
    expect(segundo?.anterior).toEqual({ paymentId: primero?.paymentId, referencia: null });
    const pagos = await ctx.db.select({ id: payment.id, status: payment.status }).from(payment).where(eq(payment.saleId, saleId));
    expect(pagos).toHaveLength(2);
    expect(pagos.filter((p) => p.status === 'pendiente')).toEqual([{ id: segundo?.paymentId, status: 'pendiente' }]);
  });

  // Leer primero, bloquear después: el pendiente que leyó sin candado ya no lo es cuando lo bloquea (su aviso lo cerró).
  it('si el pendiente anterior falla mientras espera su candado, no lo vence: anterior vacío y un solo pendiente', async () => {
    const ana = await makeStudent(ctx.db, 'Bea');
    const { saleId, paymentId: viejo } = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30, pendiente: {} });
    const now = new Date();
    const cierraConSuAviso = async (tx: Tx) => {
      await tx.select({ id: payment.id }).from(payment).where(eq(payment.id, viejo!)).for('update');
      await tx.update(payment).set({ status: 'fallido', failureCode: 'fondos', closedAt: now }).where(eq(payment.id, viejo!));
    };
    const intento = () => inBookingTx(ctx.newDb(), (tx) => nuevoPagoPendienteTx(tx, { saleId, method: 'en_linea', proveedor: 'simulado' }, now));
    const [r] = await overlap(cierraConSuAviso, [intento]);
    expect(r.status).toBe('fulfilled');
    const nuevo = r.status === 'fulfilled' ? r.value : null;
    expect(nuevo?.anterior).toBeNull();
    const pagos = await ctx.db.select({ id: payment.id, status: payment.status }).from(payment).where(eq(payment.saleId, saleId));
    expect(pagos).toHaveLength(2);
    expect(pagos.find((p) => p.id === viejo)?.status).toBe('fallido');
    expect(pagos.filter((p) => p.status === 'pendiente')).toEqual([{ id: nuevo?.paymentId, status: 'pendiente' }]);
  });
});
