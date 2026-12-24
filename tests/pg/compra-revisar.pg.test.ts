import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { payment, receipt, sale, studentPackage } from '@/db/schema';
import { revisarCompra } from '@/lib/compra/revisar';
import { makeStudent, makeStudio } from '../helpers/booking';
import { cobroEs } from '../helpers/avisos';
import { compraDePrueba } from '../helpers/compra';
import { nuevoConductorFalso } from '../helpers/pagos-falso';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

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

describe('revisar la misma compra desde dos pestañas a la vez (spec 3b §4: gana el primero; el otro no hace nada)', () => {
  // Revisión, hallazgo 8: las dos esperan en el UPDATE del turno (la fila del pago la tiene otra conexión); al soltarla,
  // una toma el turno y la otra ya no lo consigue. Una sola pregunta a la pasarela, un paquete y un recibo.
  it('pagada: una sola consulta, un paquete y un recibo; quien tuvo el turno la ve pagada', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const c = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 60_000), pendiente: { referencia: 'ch_ana' } });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_ana', montoCents: c.totalCents, moneda: 'MXN', cobradoEn: now }));
    const revisar = () => revisarCompra(ctx.newDb(), ana, c.saleId, now, { conductor: pasarela });
    const r = await overlap((tx) => tx.select({ id: payment.id }).from(payment).where(eq(payment.id, c.paymentId)).for('update'), [revisar, revisar]);
    const estados = r.map((x) => (x.status === 'fulfilled' ? x.value?.vista.estado : x.reason));
    expect(estados).toContain('pagada_sin_clase');
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await ctx.db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
    expect(await ctx.db.select({ id: receipt.id }).from(receipt).where(eq(receipt.saleId, c.saleId))).toHaveLength(1);
    // La otra pestaña vio lo guardado; en su siguiente revisión la ve pagada, sin preguntar otra vez.
    expect((await revisarCompra(ctx.db, ana, c.saleId, new Date(now.getTime() + 1000), { conductor: pasarela }))?.vista.estado).toBe('pagada_sin_clase');
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
  });

  // Fable 3, IMPORTANTE 2 de F1: cerrada, con P1 vencido en el aire y P2 (el último) cancelado. Las dos pestañas preguntan
  // por P1 y su turno las ordena igual: una sola consulta, un paquete y un recibo.
  it('cerrada con un pago anterior en el aire que dice pagado: una sola consulta por P1, un paquete y un recibo', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const hace = (min: number) => new Date(now.getTime() - min * 60_000);
    const c = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: hace(40), minutos: 30, status: 'vencida', pendiente: { referencia: 'ch_ana_p1' } });
    await ctx.db.update(payment).set({ status: 'vencido', closedAt: hace(35), gatewayState: 'sin_respuesta', checkedAt: hace(20) }).where(eq(payment.id, c.paymentId));
    await ctx.db.insert(payment).values({
      saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'vencido', provider: 'simulado', providerRef: 'ch_ana_p2', excess: false,
      gatewayState: 'no_pagado', createdAt: hace(35), closedAt: hace(10),
    });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_ana_p1', montoCents: c.totalCents, moneda: 'MXN', cobradoEn: hace(30) }));
    const revisar = () => revisarCompra(ctx.newDb(), ana, c.saleId, now, { conductor: pasarela });
    await overlap((tx) => tx.select({ id: payment.id }).from(payment).where(eq(payment.id, c.paymentId)).for('update'), [revisar, revisar]);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: 'ch_ana_p1', pagoId: c.paymentId });
    expect((await ctx.db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId)))[0].status).toBe('pagada');
    expect(await ctx.db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
    expect(await ctx.db.select({ id: receipt.id }).from(receipt).where(eq(receipt.saleId, c.saleId))).toHaveLength(1);
  });

  // T10: pasadas las 24 h del seguimiento, el vencido marcado sin referencia lo consulta «revisar» por el id del pago. Dos
  // pestañas a la vez: el turno deja preguntar a una sola, y la otra contesta con lo guardado (sigue marcado).
  it('cerrada hace más de 24 h con un vencido marcado sin referencia: una sola consulta, por el id del pago', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const hace = (min: number) => new Date(now.getTime() - min * 60_000);
    const c = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: hace(25 * 60 + 30), minutos: 30, status: 'vencida', pendiente: {} });
    await ctx.db.update(payment).set({ status: 'vencido', closedAt: c.expiresAt, gatewayState: 'sin_respuesta', checkedAt: hace(120) }).where(eq(payment.id, c.paymentId));
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso' }));
    const revisar = () => revisarCompra(ctx.newDb(), ana, c.saleId, now, { conductor: pasarela });
    const r = await overlap((tx) => tx.select({ id: payment.id }).from(payment).where(eq(payment.id, c.paymentId)).for('update'), [revisar, revisar]);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value?.vista.estado : x.reason))).toEqual(['confirmando', 'confirmando']);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: undefined, pagoId: c.paymentId });
    expect((await ctx.db.select({ gatewayState: payment.gatewayState }).from(payment).where(eq(payment.id, c.paymentId)))[0].gatewayState).toBe('en_proceso');
  });
});
