import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, payment, paymentHold, receipt, sale, studentPackage } from '@/db/schema';
import { runBookingTick } from '@/lib/booking/clock';
import type * as Conductores from '@/lib/pagos/conductores';
import { runPagosTick } from '@/lib/pagos/reloj';
import { PasarelaLentaError } from '@/lib/pagos/tipos';
import { at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { cobroEs } from './helpers/avisos';
import { compraDePrueba, type CompraDePruebaInput } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { pagoPendienteDePrueba } from './helpers/dinero';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * N2 (spec 3b §5.6 y §6.6): el reloj de pagos suelta el lugar apartado a su hora (`lugares`) y sigue los cobros que quedaron
 * en el aire (`seguimiento`); el de reservas tiene su red (`apartados`). La pasarela es la falsa; `consultarPago` y
 * `consultarVencido` toman `conductorDe` del mismo módulo, así que el mock les llega.
 */
const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  const dar = () => {
    if (h.conductor instanceof Error) throw h.conductor;
    return h.conductor;
  };
  return { ...real, conductorDe: vi.fn(dar), conductorParaCobrar: vi.fn(dar) };
});

const NOW = at('2026-11-23', '10:00'); // la hora del lugar
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);
const seg = (n: number) => new Date(NOW.getTime() + n * 1_000);

let db: Db;
let ana: string;
let studio: Studio;
let clase: string;
let pasarela: ConductorFalso;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  clase = await makeClass(db, studio, '2026-11-24', '08:00');
  pasarela = nuevoConductorFalso();
  h.conductor = pasarela;
});

/**
 * La compra nace 10 minutos antes de NOW: su lugar vence a NOW (los 10 de `compraDePrueba`) y la venta a min(20) (sus 30
 * por omisión), así que `vencer` no la toca en estas pruebas. Con el contrato de G1: `pendiente: { referencia }`.
 */
const nueva = (o: Partial<Omit<CompraDePruebaInput, 'pendiente'>> = {}) =>
  compraDePrueba(db, { studentId: ana, classId: clase, reformerId: studio.reformers[2].id, now: min(-10), pendiente: { referencia: 'ch_1' }, ...o });
const estadoLugar = async (id: string) =>
  (await db.select({ status: paymentHold.status, closeReason: paymentHold.closeReason }).from(paymentHold).where(eq(paymentHold.id, id)))[0];
const pago = async (id: string) =>
  (await db.select({ status: payment.status, gatewayState: payment.gatewayState, checkedAt: payment.checkedAt }).from(payment).where(eq(payment.id, id)))[0];

describe('lugares (spec 3b, §5.6)', () => {
  it('antes de su hora no pregunta', async () => {
    await nueva();
    expect((await runPagosTick(db, min(-1))).lugares).toBe(0);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });
  it('a su hora, sin pagar: vence por tiempo, se ofrece y el pago anota «no_pagado»', async () => {
    const c = await nueva();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_1' }));
    expect((await runPagosTick(db, NOW)).lugares).toBe(1);
    expect(await estadoLugar(c.holdId!)).toEqual({ status: 'vencido', closeReason: 'tiempo' });
    expect(await db.select({ gatewayState: payment.gatewayState, checkedAt: payment.checkedAt }).from(payment)).toContainEqual({ gatewayState: 'no_pagado', checkedAt: NOW });
  });
  it('a su hora, la pasarela dice pagado: se aplica y la clase queda reservada', async () => {
    const c = await nueva();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents, cobradoEn: min(-1) }));
    await runPagosTick(db, NOW);
    expect(await estadoLugar(c.holdId!)).toMatchObject({ status: 'usado' });
    expect(await db.select().from(booking)).toHaveLength(1);
  });
  it.each([
    ['en proceso', () => pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' })), 'en_proceso'],
    ['la pasarela no contesta', () => pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000)), 'sin_respuesta'],
  ] as const)('%s: espera 2 minutos y luego vence (casos 11 y 15)', async (_, preparar, anotado) => {
    const c = await nueva();
    preparar();
    expect((await runPagosTick(db, min(1))).lugares).toBe(0);
    expect(await estadoLugar(c.holdId!)).toMatchObject({ status: 'apartado' });
    expect(await db.select({ gatewayState: payment.gatewayState }).from(payment)).toContainEqual({ gatewayState: anotado });
    expect((await runPagosTick(db, min(2))).lugares).toBe(1);
  });
  it('caso 15: en proceso a su hora, y el banco lo aprueba dentro de los 2 minutos: reserva (revisión, hallazgo 16)', async () => {
    const c = await nueva();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' }));
    expect((await runPagosTick(db, min(1))).lugares).toBe(0); // espera
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents, cobradoEn: seg(80) }));
    await runPagosTick(db, seg(90));
    // El lugar seguía `apartado`: la entrega reserva aunque el cobro sea de después de su hora (§6.2).
    expect(await estadoLugar(c.holdId!)).toMatchObject({ status: 'usado' });
    expect(await db.select({ studentId: booking.studentId, classId: booking.classId }).from(booking)).toEqual([{ studentId: ana, classId: clase }]);
  });
  it('un lugar cuyo pago ya venció (quinto rechazo) se cierra sin preguntar', async () => {
    const c = await nueva();
    await db.update(payment).set({ status: 'vencido', closedAt: min(-1) }).where(eq(payment.id, c.paymentId));
    expect((await runPagosTick(db, NOW)).lugares).toBe(1);
    expect(await estadoLugar(c.holdId!)).toEqual({ status: 'vencido', closeReason: 'tiempo' });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });
});

describe('vencer anota lo que no pudo preguntar (revisión, hallazgo 11)', () => {
  // Sin clase: sin lugar, para que solo actúe `vencer`. Las dos ventas vencen a NOW; la de ch_a, un minuto antes.
  const sinClase = (referencia: string | null, nace: Date) =>
    compraDePrueba(db, { studentId: ana, now: nace, minutos: 30, pendiente: referencia ? { referencia } : {} });
  const estados = () => db.select({ id: payment.id, status: payment.status, gatewayState: payment.gatewayState }).from(payment);

  it('con la pasarela caída, la segunda no se pregunta pero queda «sin_respuesta», y `seguimiento` las consulta después', async () => {
    const a = await sinClase('ch_a', min(-31));
    const b = await sinClase('ch_b', min(-30));
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    expect((await runPagosTick(db, min(2))).vencer).toBe(2); // fuera de la gracia
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await estados()).toEqual(expect.arrayContaining([
      { id: a.paymentId, status: 'vencido', gatewayState: 'sin_respuesta' },
      { id: b.paymentId, status: 'vencido', gatewayState: 'sin_respuesta' },
    ]));
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_a' }));
    expect((await runPagosTick(db, min(12))).seguimiento).toBe(2);
  });

  it('un pago sin referencia no se anota: nunca enseñó la pieza y no se pudo pagar', async () => {
    const a = await sinClase('ch_a', min(-31));
    const b = await sinClase(null, min(-30));
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    await runPagosTick(db, min(2));
    expect(await estados()).toEqual(expect.arrayContaining([
      { id: a.paymentId, status: 'vencido', gatewayState: 'sin_respuesta' },
      { id: b.paymentId, status: 'vencido', gatewayState: null },
    ]));
  });
});

describe('seguimiento (spec 3b, §6.6)', () => {
  async function cerrada(gatewayState: 'en_proceso' | 'sin_respuesta' = 'en_proceso') {
    // `minutos: 10`: la venta vence a NOW con su lugar, y las 24 horas del seguimiento se cuentan desde NOW.
    const c = await nueva({ minutos: 10, lugar: { status: 'vencido', closeReason: 'tiempo' } });
    await db.update(sale).set({ status: 'vencida', closedAt: NOW }).where(eq(sale.id, c.saleId));
    await db.update(payment).set({ status: 'vencido', closedAt: NOW, gatewayState, checkedAt: NOW }).where(eq(payment.id, c.paymentId));
    return c;
  }
  it('pregunta cada 10 minutos, no antes', async () => {
    await cerrada();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' }));
    expect((await runPagosTick(db, min(9))).seguimiento).toBe(0);
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(1);
    expect((await runPagosTick(db, min(15))).seguimiento).toBe(0);
  });
  it('si se pagó: paquete y recibo (caso 25)', async () => {
    const c = await cerrada();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents, cobradoEn: min(5) }));
    await runPagosTick(db, min(10));
    expect(await db.select({ id: studentPackage.id }).from(studentPackage)).toHaveLength(1);
    expect(await db.select({ kind: receipt.kind }).from(receipt)).toEqual([{ kind: 'pago' }]);
  });
  it('pasadas 24 horas de su hora ya no pregunta; «no_pagado» tampoco se sigue', async () => {
    const c = await cerrada();
    expect((await runPagosTick(db, min(24 * 60 + 1))).seguimiento).toBe(0);
    await db.update(payment).set({ gatewayState: 'no_pagado', checkedAt: null }).where(eq(payment.id, c.paymentId));
    expect((await runPagosTick(db, min(30))).seguimiento).toBe(0);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });

  // Decisión 14: todo pago vencido marcado se consulta, no solo el último de su venta.
  it('dos pagos vencidos marcados en la misma venta: se consultan los dos', async () => {
    const c = await cerrada('sin_respuesta');
    const otro = await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, referencia: 'ch_2', now: NOW });
    await db.update(payment).set({ status: 'vencido', closedAt: NOW, gatewayState: 'en_proceso', checkedAt: NOW }).where(eq(payment.id, otro));
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' }));
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(2);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
  });

  // Decisión 15: un vencido se consulta con `consultarVencido`, que cancela allá lo que sigue vivo.
  it('un vencido marcado cuyo cobro sigue vivo: se pide cancelar, y la marca se va si la pasarela lo confirma', async () => {
    const c = await cerrada('sin_respuesta');
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_1' }));
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(1);
    expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(1);
    expect(await pago(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
    expect((await runPagosTick(db, min(20))).seguimiento).toBe(0); // ya no se sigue
  });
  it('un vencido marcado cuyo cobro sigue vivo y la pasarela no confirma la cancelación: queda marcado y se sigue', async () => {
    const c = await cerrada('sin_respuesta');
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_1' }));
    pasarela.cancelarCobro.mockResolvedValue(false);
    await runPagosTick(db, min(10));
    expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(1);
    expect(await pago(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    await runPagosTick(db, min(20));
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
  });
  it('un vencido marcado cuyo cobro ya murió: la marca se va sin cancelar', async () => {
    const c = await cerrada('sin_respuesta');
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'vencido', referencia: 'ch_1' }));
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(1);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await pago(c.paymentId)).toMatchObject({ gatewayState: 'no_pagado', checkedAt: min(10) });
  });
  it('con la pasarela caída en la vuelta, los demás se anotan sin preguntar (`sinPreguntar`) y esperan 10 minutos', async () => {
    const a = await cerrada('en_proceso');
    const otra = await compraDePrueba(db, { studentId: ana, now: min(-10), minutos: 10, pendiente: { referencia: 'ch_2' }, lugar: null });
    await db.update(sale).set({ status: 'cancelada', closedAt: NOW }).where(eq(sale.id, otra.saleId));
    await db.update(payment).set({ status: 'vencido', closedAt: NOW, gatewayState: 'en_proceso', checkedAt: NOW }).where(eq(payment.id, otra.paymentId));
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(0);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    for (const id of [a.paymentId, otra.paymentId]) expect(await pago(id)).toMatchObject({ gatewayState: 'sin_respuesta', checkedAt: min(10) });
    expect((await runPagosTick(db, min(15))).seguimiento).toBe(0);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
  });
});

describe('la red del reloj de reservas (caso 24)', () => {
  it('con el reloj de pagos parado, el lugar se suelta pasados 2 minutos de su hora', async () => {
    const c = await nueva();
    expect((await runBookingTick(db, min(2))).apartados).toBe(0);
    expect((await runBookingTick(db, new Date(min(2).getTime() + 1))).apartados).toBe(1);
    expect(await estadoLugar(c.holdId!)).toEqual({ status: 'vencido', closeReason: 'tiempo' });
  });
});
