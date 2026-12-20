import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Tx } from '@/db';
import { classSession, payment, paymentHold, sale, simulatedCharge } from '@/db/schema';
import { addDays, studioDate } from '@/lib/booking/time';
import { consultarPago } from '@/lib/compra/consultar';
import { empezarCompra, reintentarCobro, type PedidoCompra } from '@/lib/compra/empezar';
import { makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { cobroEs } from '../helpers/avisos';
import { compraDePrueba, tipoDe } from '../helpers/compra';
import { nuevoConductorFalso } from '../helpers/pagos-falso';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools } from './overlap';

vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
beforeAll(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => {
  vi.unstubAllEnvs();
  await ctx?.stop();
});

const { overlap } = overlapTools(() => ctx);
const valor = (x: PromiseSettledResult<unknown>) => (x.status === 'fulfilled' ? x.value : x.reason);
async function pedido(key: string, extra: Partial<PedidoCompra> = {}): Promise<PedidoCompra> {
  const t = await tipoDe(ctx.db, key);
  const [c] = extra.classId ? await ctx.db.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, extra.classId)) : [];
  const vio = { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays, ...(c ? { startsAt: c.startsAt.toISOString() } : {}) };
  return { ventaId: randomUUID(), typeId: t.id, vio, ...extra };
}

describe('empezar una compra con dos a la vez (spec 3b §17)', () => {
  // Revisión, hallazgo 41: no hay índice de una compra abierta por alumna; lo cuidan el candado y la relectura.
  it('dos pestañas con «Continuar» a la vez (dos ventaId): una sola compra abierta', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const pa = await pedido('12');
    const pb = await pedido('12');
    const r = await overlap(holdStudent(ana), [() => empezarCompra(ctx.newDb(), ana, pa, now), () => empezarCompra(ctx.newDb(), ana, pb, now)], { inOrder: true });
    expect(r.map(valor)).toEqual([
      { ok: true, saleId: pa.ventaId, abierta: true },
      { ok: true, saleId: pa.ventaId, abierta: true },
    ]);
    expect(await ctx.db.select({ id: sale.id }).from(sale).where(and(eq(sale.studentId, ana), eq(sale.status, 'abierta')))).toEqual([{ id: pa.ventaId }]);
    expect(await ctx.db.select().from(payment).where(eq(payment.saleId, pa.ventaId))).toHaveLength(1);
  });

  // Revisión, hallazgo 3: el segundo toque, bajo candado, ve que el pago ya no es el rechazado y no vence el nuevo.
  it('dos toques a «Intentar otra vez» tras un rechazo: un solo pago nuevo y un solo cobro', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const c = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await ctx.db.update(payment).set({ failureCode: 'fondos' }).where(eq(payment.id, c.paymentId));
    const pasarela = nuevoConductorFalso();
    const toque = () => reintentarCobro(ctx.newDb(), ana, c.saleId, now, { conductor: pasarela });
    const r = await overlap(holdStudent(ana), [toque, toque]);
    expect(r.map(valor)).toEqual([{ abierta: true }, { abierta: true }]);
    const pagos = await ctx.db.select({ status: payment.status }).from(payment).where(eq(payment.saleId, c.saleId));
    expect(pagos.map((x) => x.status).sort()).toEqual(['pendiente', 'vencido']);
    expect(pasarela.crearCobro).toHaveBeenCalledTimes(1);
  });

  it('caso 1: dos toques a «Continuar» a la vez: una compra, un pago, un cobro', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const p = await pedido('12');
    const toque = () => empezarCompra(ctx.newDb(), ana, p, now);
    const r = await overlap(holdStudent(ana), [toque, toque]);
    expect(r.map(valor)).toEqual([
      { ok: true, saleId: p.ventaId, abierta: true },
      { ok: true, saleId: p.ventaId, abierta: true },
    ]);
    expect(await ctx.db.select({ id: sale.id }).from(sale).where(eq(sale.studentId, ana))).toHaveLength(1);
    const pagos = await ctx.db.select().from(payment).where(eq(payment.saleId, p.ventaId));
    expect(pagos).toEqual([expect.objectContaining({ status: 'pendiente', providerRef: expect.any(String) })]);
    expect(await ctx.db.select().from(simulatedCharge).where(eq(simulatedCharge.paymentId, pagos[0].id))).toHaveLength(1);
  });

  it('caso 12: dos alumnas por el mismo reformer: una lo aparta y a la otra se le dice antes de la tarjeta', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const bea = await makeStudent(ctx.db, 'Bea');
    const now = new Date();
    const cls = await makeClass(ctx.db, studio, addDays(studioDate(now), 2), '18:00');
    const r2 = studio.reformers[1].id;
    const pa = await pedido('12', { classId: cls, reformerId: r2 });
    const pb = await pedido('12', { classId: cls, reformerId: r2 });
    const r = await overlap(holdClass(cls), [() => empezarCompra(ctx.newDb(), ana, pa, now), () => empezarCompra(ctx.newDb(), bea, pb, now)], { inOrder: true });
    expect(r.map(valor)).toEqual([
      { ok: true, saleId: pa.ventaId, abierta: true },
      { ok: false, motivo: 'lugar_tomado' },
    ]);
    expect(await ctx.db.select({ studentId: paymentHold.studentId }).from(paymentHold).where(eq(paymentHold.classId, cls))).toEqual([{ studentId: ana }]);
    expect(await ctx.db.select({ id: sale.id }).from(sale).where(eq(sale.studentId, bea))).toEqual([]);
  });

  it('caso 10: empieza otra compra justo cuando se paga la primera: no la cancela y la lleva a la pagada', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const vieja = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - 60_000), pendiente: { referencia: 'ch_vieja' } });
    // La pasarela todavía no lo sabe cuando pregunta; el aviso la paga mientras la compra nueva espera el candado de la alumna.
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_vieja' }));
    const p = await pedido('12');
    // Lo mismo que deja `pagoEnLineaPagadoDePrueba`, dentro de la transacción que tiene el candado.
    const pagaMientras = async (tx: Tx) => {
      await holdStudent(ana)(tx);
      await tx.update(payment).set({ status: 'pagado', paidAt: now }).where(eq(payment.id, vieja.paymentId!));
      await tx.update(sale).set({ status: 'pagada', paidAt: now }).where(eq(sale.id, vieja.saleId));
    };
    const r = await overlap(pagaMientras, [() => empezarCompra(ctx.newDb(), ana, p, now, { conductor: pasarela })]);
    expect(r.map(valor)).toEqual([{ ok: false, motivo: 'ya_pagada', saleId: vieja.saleId }]);
    expect((await ctx.db.select({ status: sale.status }).from(sale).where(eq(sale.id, vieja.saleId)))[0].status).toBe('pagada');
    expect(await ctx.db.select({ id: sale.id }).from(sale).where(eq(sale.id, p.ventaId))).toEqual([]);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });
});

// Tercera vuelta de la revisión de K2 (decisión 16), en Postgres real: el pago se leyó `pendiente` y, mientras se
// preguntaba, otra conexión lo vence con su cancelación sin confirmar (como lo deja el reloj: `vencido` y `sin_respuesta`).
// La transacción de `consultarPago` espera su candado, vuelve a leer y lo ve `vencido`: con el cobro vivo allá, la marca
// se queda y solo se mueve `checked_at`.
describe('consultarPago con un pago que vence a media pregunta (decisión 16)', () => {
  it('el cobro sigue vivo: no_pagado vivo, y la marca sin_respuesta se queda', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const c = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_decision16' } });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_decision16' }));
    const venceYMarca = (tx: Tx) =>
      tx.update(payment).set({ status: 'vencido', closedAt: now, gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId!));
    const r = await overlap(venceYMarca, [() => consultarPago(ctx.newDb(), c.paymentId!, now, { conductor: pasarela })]);
    expect(r.map(valor)).toEqual([{ tipo: 'no_pagado', rechazo: null, vivo: true }]);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await ctx.db.select({ status: payment.status, gatewayState: payment.gatewayState, checkedAt: payment.checkedAt }).from(payment).where(eq(payment.id, c.paymentId!))).toEqual([
      { status: 'vencido', gatewayState: 'sin_respuesta', checkedAt: now },
    ]);
  });
});
