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
import { PasarelaLentaError } from '@/lib/pagos/tipos';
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

const { conCambioEnMedio, overlap } = overlapTools(() => ctx);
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

  // R34: la pasarela dijo «sin pagar» y, ya formado detrás del candado, llega el `cobro.en_proceso` del otro aparato.
  it('«Intentar otra vez» y el pago pasa a en proceso antes del candado: no lo vence ni abre otro cobro', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const ref = `ch_r34_${randomUUID().slice(0, 8)}`;
    const c = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: ref } });
    await ctx.db.update(payment).set({ failureCode: 'fondos', gatewayState: 'rechazado' }).where(eq(payment.id, c.paymentId));
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: ref }));
    const r = await conCambioEnMedio(
      holdStudent(ana),
      [() => reintentarCobro(ctx.newDb(), ana, c.saleId, now, { conductor: pasarela })],
      () => ctx.newDb().update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, c.paymentId)),
      [],
    );
    expect(r.map(valor)).toEqual([{ abierta: false }]);
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await ctx.db.select({ status: payment.status, gatewayState: payment.gatewayState }).from(payment).where(eq(payment.saleId, c.saleId))).toEqual([{ status: 'pendiente', gatewayState: 'en_proceso' }]);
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

  // Hallazgo de Fable (F1, dos aparatos): la gemela del caso 10 con «en proceso» en vez de «pagado». El paso 1 consulta la
  // anterior y la pasarela dice pendiente; ya formada detrás del candado de la alumna, llega el `cobro.en_proceso` del otro
  // aparato. Bajo candado no se cancela ni se crea otra: confirmando con la anterior (spec 3b §3, paso 1, y caso 4).
  it('caso 10 con en proceso: la anterior pasa a en proceso antes del candado y sale confirmando, sin cancelar ni crear', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const ref = `ch_k2_${randomUUID().slice(0, 8)}`; // la base se comparte entre las pruebas del archivo
    const vieja = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - 60_000), pendiente: { referencia: ref } });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: ref }));
    const p = await pedido('12');
    const r = await conCambioEnMedio(
      holdStudent(ana),
      [() => empezarCompra(ctx.newDb(), ana, p, now, { conductor: pasarela })],
      () => ctx.db.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, vieja.paymentId)),
      [],
    );
    expect(r.map(valor)).toEqual([{ ok: false, motivo: 'confirmando', saleId: vieja.saleId }]);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect((await ctx.db.select({ status: sale.status }).from(sale).where(eq(sale.id, vieja.saleId)))[0].status).toBe('abierta');
    expect(await ctx.db.select({ status: payment.status, gatewayState: payment.gatewayState }).from(payment).where(eq(payment.id, vieja.paymentId))).toEqual([
      { status: 'pendiente', gatewayState: 'en_proceso' },
    ]);
    expect(await ctx.db.select({ id: sale.id }).from(sale).where(eq(sale.id, p.ventaId))).toEqual([]);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  // Variante (b): se leyó sin referencia y la pasarela no contestó (sin pieza enseñada, el paso 1 deja cancelarla); ya
  // formada detrás del candado, el `pedirCobro` del otro aparato le anota la referencia y le enseña la pieza.
  it('variante (b): la anterior sin referencia y sin respuesta recibe su referencia antes del candado: confirmando', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const vieja = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - 60_000), pendiente: {} });
    const ref = `ch_k2_${randomUUID().slice(0, 8)}`;
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    const p = await pedido('12');
    const r = await conCambioEnMedio(
      holdStudent(ana),
      [() => empezarCompra(ctx.newDb(), ana, p, now, { conductor: pasarela })],
      () => ctx.db.update(payment).set({ providerRef: ref }).where(eq(payment.id, vieja.paymentId)),
      [],
    );
    expect(r.map(valor)).toEqual([{ ok: false, motivo: 'confirmando', saleId: vieja.saleId }]);
    expect((await ctx.db.select({ status: sale.status }).from(sale).where(eq(sale.id, vieja.saleId)))[0].status).toBe('abierta');
    expect(await ctx.db.select({ status: payment.status, providerRef: payment.providerRef, gatewayState: payment.gatewayState }).from(payment).where(eq(payment.id, vieja.paymentId))).toEqual([
      { status: 'pendiente', providerRef: ref, gatewayState: 'sin_respuesta' },
    ]);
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

// Fable 3 (F1), respuesta del usuario del 2026-12-20, en Postgres real con dos aparatos a la vez: con la compra anterior
// vencida y un pago suyo vencido todavía confirmándose, ninguna de las dos empieza otra; las dos llevan a la que se confirma.
describe('dos aparatos a la vez con la anterior vencida y su pago confirmándose (Fable 3, caso 4)', () => {
  /** Una compra que venció hace 10 minutos, con su pago vencido y marcado `quedo` (null: su cancelación aún sin anotar). */
  async function vencida(ana: string, now: Date, quedo: 'en_proceso' | 'sin_respuesta' | null) {
    const vieja = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - 40 * 60_000), status: 'vencida', pendiente: { referencia: `ch_fable3_${randomUUID().slice(0, 8)}` } });
    await ctx.db.update(payment).set({ status: 'vencido', closedAt: vieja.expiresAt, gatewayState: quedo }).where(eq(payment.id, vieja.paymentId));
    return vieja;
  }
  const ventasNuevas = (ana: string, viejaId: string) =>
    ctx.db.select({ id: sale.id }).from(sale).where(eq(sale.studentId, ana)).then((xs) => xs.filter((x) => x.id !== viejaId));

  it('marcado en proceso: las dos dicen confirmando con la anterior y no nace ninguna venta', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const vieja = await vencida(ana, now, 'en_proceso');
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: vieja.referencia }));
    const pa = await pedido('12');
    const pb = await pedido('ilimitado');
    // Las dos esperan el candado del pago en la consulta (`consultarPago` lo bloquea para anotar) y salen juntas.
    const r = await overlap((tx) => tx.select({ id: payment.id }).from(payment).where(eq(payment.id, vieja.paymentId)).for('update'), [
      () => empezarCompra(ctx.newDb(), ana, pa, now, { conductor: pasarela }),
      () => empezarCompra(ctx.newDb(), ana, pb, now, { conductor: pasarela }),
    ]);
    expect(r.map(valor)).toEqual([
      { ok: false, motivo: 'confirmando', saleId: vieja.saleId },
      { ok: false, motivo: 'confirmando', saleId: vieja.saleId },
    ]);
    expect(await ventasNuevas(ana, vieja.saleId)).toEqual([]);
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });

  // El candado y la relectura (como la decisión 14): las dos pasan el paso 1 sin nada marcado y esperan a la alumna;
  // mientras, el pago de la vencida queda marcado (su cancelación no se confirmó). Bajo candado lo ven, repiten el paso 1,
  // preguntan por él y ninguna empieza otra.
  it('queda marcado mientras las dos esperan el candado de la alumna: las dos repiten, preguntan y dicen confirmando', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const vieja = await vencida(ana, now, null);
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: vieja.referencia }));
    const pa = await pedido('12');
    const pb = await pedido('ilimitado');
    const marcaMientras = async (tx: Tx) => {
      await holdStudent(ana)(tx);
      await tx.update(payment).set({ gatewayState: 'sin_respuesta' }).where(eq(payment.id, vieja.paymentId));
    };
    const r = await overlap(marcaMientras, [
      () => empezarCompra(ctx.newDb(), ana, pa, now, { conductor: pasarela }),
      () => empezarCompra(ctx.newDb(), ana, pb, now, { conductor: pasarela }),
    ]);
    expect(r.map(valor)).toEqual([
      { ok: false, motivo: 'confirmando', saleId: vieja.saleId },
      { ok: false, motivo: 'confirmando', saleId: vieja.saleId },
    ]);
    expect(await ventasNuevas(ana, vieja.saleId)).toEqual([]);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });
});

// Hallazgo de Fable (F1), de verdad en Postgres y con dos conexiones: S2 cancela S1 y vence su pago P1 marcado en la misma
// transacción; mientras la pasarela tarda en confirmar esa cancelación, otro aparato intenta S3. Lee P1 marcado (Fable 3),
// pregunta, la pasarela no contesta y dice confirmando con S1: no nace S3. Ya confirmada, la marca se va.
describe('dos aparatos mientras se cancela el cobro de la anterior (hallazgo de Fable, F1)', () => {
  it('S3 no nace mientras la cancelación del cobro de S1 no se confirma; confirmada, P1 queda sin marca', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const now = new Date();
    const s1 = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - 60_000), pendiente: { referencia: `ch_s1_${randomUUID().slice(0, 8)}` } });
    let llego!: () => void;
    const enLaCancelacion = new Promise<void>((r) => (llego = r));
    let confirmar!: (ok: boolean) => void;
    const respuesta = new Promise<boolean>((r) => (confirmar = r));
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: s1.referencia }));
    pasarela.cancelarCobro.mockImplementationOnce(async () => {
      llego();
      return respuesta;
    });
    const mudo = nuevoConductorFalso();
    mudo.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    const s2 = await pedido('12');
    const deS2 = empezarCompra(ctx.newDb(), ana, s2, now, { conductor: pasarela });
    try {
      await enLaCancelacion;
      const [marca] = await ctx.db.select({ g: payment.gatewayState }).from(payment).where(eq(payment.id, s1.paymentId));
      expect(marca.g).toBe('sin_respuesta');
      const s3 = await pedido('ilimitado');
      expect(await empezarCompra(ctx.newDb(), ana, s3, now, { conductor: mudo })).toEqual({ ok: false, motivo: 'confirmando', saleId: s1.saleId });
      expect(await ctx.db.select({ id: sale.id }).from(sale).where(eq(sale.id, s3.ventaId))).toEqual([]);
    } finally {
      confirmar(true);
    }
    expect(await deS2).toEqual({ ok: true, saleId: s2.ventaId, abierta: true });
    const [p1] = await ctx.db.select({ status: payment.status, g: payment.gatewayState }).from(payment).where(eq(payment.id, s1.paymentId));
    expect(p1).toEqual({ status: 'vencido', g: 'no_pagado' });
  });
});
