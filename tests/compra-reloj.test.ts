import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, payment, paymentHold, receipt, sale, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { runBookingTick } from '@/lib/booking/clock';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { empezarCompra, type PedidoCompra } from '@/lib/compra/empezar';
import type * as Aplicar from '@/lib/pagos/aplicar';
import type * as Conductores from '@/lib/pagos/conductores';
import { conductorDe } from '@/lib/pagos/conductores';
import { runPagosTick } from '@/lib/pagos/reloj';
import { PasarelaLentaError } from '@/lib/pagos/tipos';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { cobroEs } from './helpers/avisos';
import { compraDePrueba, tipoDe, type CompraDePruebaInput } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { pagoPendienteDePrueba } from './helpers/dinero';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * N2 (spec 3b §5.6 y §6.6): el reloj de pagos suelta el lugar apartado a su hora (`lugares`) y sigue los cobros que quedaron
 * en el aire (`seguimiento`); el de reservas tiene su red (`apartados`). La pasarela es la falsa; `consultarPago` y
 * `consultarVencido` toman `conductorDe` del mismo módulo, así que el mock les llega.
 */
const h = vi.hoisted(() => ({ conductor: null as unknown, fallaAplicar: null as unknown }));
// `empezarCompra` (hallazgo de Fable, F1) con el cobro en línea encendido; el reloj no lo mira.
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  const dar = () => {
    if (h.conductor instanceof Error) throw h.conductor;
    return h.conductor;
  };
  return { ...real, conductorDe: vi.fn(dar), conductorParaCobrar: vi.fn(dar) };
});
/* `h.fallaAplicar`: la siguiente `aplicarAvisoTx` lanza eso (una falla del programa), una sola vez: la consulta pagada no se aplica. */
vi.mock('@/lib/pagos/aplicar', async (importOriginal) => {
  const real = await importOriginal<typeof Aplicar>();
  return {
    ...real,
    aplicarAvisoTx: vi.fn(async (...args: Parameters<typeof real.aplicarAvisoTx>) => {
      const falla = h.fallaAplicar;
      h.fallaAplicar = null;
      if (falla) throw falla;
      return real.aplicarAvisoTx(...args);
    }),
  };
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
  h.fallaAplicar = null;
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
/** La clase llena alrededor del lugar de Ana (el reformer 2) y Cris esperando en la fila. Va después de `nueva()`. */
async function llenaConFila(): Promise<string> {
  for (const i of [0, 1, 3, 4]) {
    const s = await makeStudent(db, `B${i}`);
    await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, min(-9));
    await book(db, alumna(s), { studentId: s, classId: clase, reformerId: studio.reformers[i].id }, min(-9));
  }
  const cris = await makeStudent(db, 'Cris');
  await grantPackage(db, SISTEMA, { studentId: cris, typeKey: '12' }, min(-9));
  await joinWaitlist(db, alumna(cris), { studentId: cris, classId: clase }, min(-9));
  return cris;
}
const ofertas = () =>
  db.select({ studentId: waitlistEntry.studentId, reformerId: waitlistEntry.reformerId }).from(waitlistEntry).where(eq(waitlistEntry.status, 'ofrecida'));

describe('lugares (spec 3b, §5.6)', () => {
  it('antes de su hora no pregunta', async () => {
    await nueva();
    expect((await runPagosTick(db, min(-1))).lugares).toBe(0);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });
  it('a su hora, sin pagar: vence por tiempo, se ofrece y el pago anota «no_pagado»', async () => {
    const c = await nueva();
    const cris = await llenaConFila();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_1' }));
    expect(await ofertas()).toEqual([]);
    expect((await runPagosTick(db, NOW)).lugares).toBe(1);
    expect(await estadoLugar(c.holdId!)).toEqual({ status: 'vencido', closeReason: 'tiempo' });
    expect(await ofertas()).toEqual([{ studentId: cris, reformerId: studio.reformers[2].id }]);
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
  it('un lugar cuyo pago ya venció sin marca (quinto rechazo) se cierra sin preguntar', async () => {
    const c = await nueva();
    await db.update(payment).set({ status: 'vencido', closedAt: min(-1) }).where(eq(payment.id, c.paymentId));
    expect((await runPagosTick(db, NOW)).lugares).toBe(1);
    expect(await estadoLugar(c.holdId!)).toEqual({ status: 'vencido', closeReason: 'tiempo' });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });
  // Decisión 17: un pago vencido marcado en su venta puede entrar todavía; `seguimiento` lo consulta, `lugares` no.
  it.each(['en_proceso', 'sin_respuesta'] as const)('un pago vencido marcado «%s» en su venta: espera los 2 minutos sin preguntar y luego cierra', async (marca) => {
    const c = await nueva();
    await db.update(payment).set({ status: 'vencido', closedAt: min(-1), gatewayState: marca, checkedAt: min(-1) }).where(eq(payment.id, c.paymentId));
    expect((await runPagosTick(db, NOW)).lugares).toBe(0);
    expect((await runPagosTick(db, seg(119))).lugares).toBe(0);
    expect(await estadoLugar(c.holdId!)).toMatchObject({ status: 'apartado' });
    expect((await runPagosTick(db, min(2))).lugares).toBe(1);
    expect(await estadoLugar(c.holdId!)).toEqual({ status: 'vencido', closeReason: 'tiempo' });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await pago(c.paymentId)).toMatchObject({ gatewayState: marca, checkedAt: min(-1) });
  });
  it('dice pagado pero la consulta no se pudo aplicar: espera aun pasados los 2 minutos', async () => {
    const c = await nueva();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents, cobradoEn: min(-1) }));
    h.fallaAplicar = new Error('se rompió');
    expect((await runPagosTick(db, min(3))).lugares).toBe(0); // fuera de la gracia
    expect(await estadoLugar(c.holdId!)).toMatchObject({ status: 'apartado' });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
  });
  it('una consulta pagada sin aplicar no se vuelve a consultar cada minuto: la aplica `avisos` a su hora y reserva', async () => {
    const c = await nueva();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents, cobradoEn: min(-1) }));
    h.fallaAplicar = new Error('se rompió');
    await runPagosTick(db, min(3));
    // Las vueltas siguientes ni la preguntan ni cierran el lugar, y no ocupa el tope.
    expect((await runPagosTick(db, min(4))).lugares).toBe(0);
    expect((await runPagosTick(db, min(5))).lugares).toBe(0);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await estadoLugar(c.holdId!)).toMatchObject({ status: 'apartado' });
    // A los 5 minutos de su error, el paso `avisos` la vuelve a aplicar: el lugar seguía apartado y la entrega reserva.
    // Sale `usado` solo porque esta prueba no corre `runBookingTick`. En producción la red del reloj de reservas
    // (`apartados`, src/lib/booking/clock.ts) cierra el lugar `vencido` pasados 2 minutos de su hora, y a los 8 la entrega
    // lo ve vencido y pagado a tiempo (cobrado a min(-1)) e intenta reservar igual (spec 3b §6.2): no sale `usado`.
    await runPagosTick(db, min(8));
    expect(await estadoLugar(c.holdId!)).toMatchObject({ status: 'usado' });
    expect(await db.select({ studentId: booking.studentId }).from(booking).where(eq(booking.classId, clase))).toEqual([{ studentId: ana }]);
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

  it('sin conductor: no pregunta y anota «sin_respuesta» con su hora en el pago con referencia; el que no tiene, no', async () => {
    const a = await sinClase('ch_a', min(-31));
    const b = await sinClase(null, min(-30));
    h.conductor = null;
    expect((await runPagosTick(db, min(2))).vencer).toBe(2);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await db.select({ id: payment.id, status: payment.status, gatewayState: payment.gatewayState, checkedAt: payment.checkedAt }).from(payment)).toEqual(
      expect.arrayContaining([
        { id: a.paymentId, status: 'vencido', gatewayState: 'sin_respuesta', checkedAt: min(2) },
        { id: b.paymentId, status: 'vencido', gatewayState: null, checkedAt: null },
      ]),
    );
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

// Hallazgo de Fable (F1): `vencer` deja el pago marcado `sin_respuesta` en la misma transacción que lo vence. Mientras su
// cancelación tarda, o si el proceso muere ahí, otra compra de la alumna no nace (Fable 3 lo pregunta); con la cancelación
// confirmada, la marca se va y ya puede.
describe('vencer: el pago queda marcado hasta que su cancelación se confirma (Fable, F1)', () => {
  const pedido = async (key: string): Promise<PedidoCompra> => {
    const t = await tipoDe(db, key);
    return { ventaId: randomUUID(), typeId: t.id, vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays } };
  };
  const mudo = () => {
    const c = nuevoConductorFalso();
    c.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    return c;
  };
  const vencible = () => compraDePrueba(db, { studentId: ana, now: min(-30), minutos: 30, pendiente: { referencia: 'ch_a' } });

  it('mientras su cobro se cancela, otra compra dice confirmando; confirmada la cancelación, ya empieza', async () => {
    const c = await vencible();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_a' }));
    let durante: unknown;
    pasarela.cancelarCobro.mockImplementationOnce(async () => {
      durante = await empezarCompra(db, ana, await pedido('12'), NOW, { conductor: mudo() });
      return true;
    });
    expect((await runPagosTick(db, NOW)).vencer).toBe(1);
    expect(durante).toEqual({ ok: false, motivo: 'confirmando', saleId: c.saleId });
    expect(await pago(c.paymentId!)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, NOW, { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
  });

  it('si el proceso muere antes de cancelar su cobro: queda marcado y otra compra dice confirmando; seguimiento lo resuelve', async () => {
    const c = await vencible();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_a' }));
    // El conductor de la pregunta y luego, al cancelar, la falla (como si el proceso muriera antes de llamar a la pasarela).
    vi.mocked(conductorDe)
      .mockImplementationOnce(() => pasarela as never)
      .mockImplementationOnce(() => {
        throw new Error('se cayó el proceso');
      });
    expect((await runPagosTick(db, NOW)).vencer).toBe(1);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await pago(c.paymentId!)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    expect(await empezarCompra(db, ana, await pedido('12'), NOW, { conductor: mudo() })).toEqual({ ok: false, motivo: 'confirmando', saleId: c.saleId });
    // `seguimiento` lo consulta a su paso de 10 minutos, lo halla vivo y lo cancela: la marca se va.
    await runPagosTick(db, min(11));
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_a');
    expect(await pago(c.paymentId!)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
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
  // Decisión 18: al primer cobro sin respuesta la vuelta corta; los demás guardan su hora y su marca y van en la siguiente.
  it('un cobro que nunca contesta no tapa a los demás: la vuelta corta y los de detrás se consultan en la siguiente', async () => {
    const a = await cerrada('en_proceso'); // ch_1, el primero del orden
    await db.update(payment).set({ checkedAt: min(-1) }).where(eq(payment.id, a.paymentId));
    const otros: string[] = [];
    for (const referencia of ['ch_2', 'ch_3']) {
      const o = await compraDePrueba(db, { studentId: ana, now: min(-10), minutos: 10, pendiente: { referencia }, lugar: null });
      await db.update(sale).set({ status: 'cancelada', closedAt: NOW }).where(eq(sale.id, o.saleId));
      await db.update(payment).set({ status: 'vencido', closedAt: NOW, gatewayState: 'en_proceso', checkedAt: NOW }).where(eq(payment.id, o.paymentId));
      otros.push(o.paymentId);
    }
    pasarela.consultarCobro.mockImplementation(async ({ referencia }) => {
      if (referencia === 'ch_1') throw new PasarelaLentaError(10_000);
      return cobroEs({ estado: 'en_proceso', referencia: referencia ?? null });
    });
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(0);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await pago(a.paymentId)).toMatchObject({ gatewayState: 'sin_respuesta', checkedAt: min(10) });
    // Lo que dijo la pasarela de los otros no se pisa con «sin_respuesta», y su hora vieja los deja primeros.
    for (const id of otros) expect(await pago(id)).toMatchObject({ gatewayState: 'en_proceso', checkedAt: NOW });
    expect((await runPagosTick(db, min(10.5))).seguimiento).toBe(2);
    expect(pasarela.consultarCobro.mock.calls.map(([q]) => q.referencia).sort()).toEqual(['ch_1', 'ch_2', 'ch_3']);
    for (const id of otros) expect(await pago(id)).toMatchObject({ gatewayState: 'en_proceso', checkedAt: min(10.5) });
  });
  // Segunda vuelta de la revisión de N2: el ASC de Postgres pone los nulos al final. Con 10 o más que nunca contestan, cada
  // vuelta corta en uno de ellos y a los 10 minutos el primero vuelve a tocar: uno sin `checked_at` no llegaba nunca.
  it('un vencido marcado sin `checked_at` (así lo deja `cancelarCobroDe`) va primero: 10 cobros mudos no lo tapan', async () => {
    const marcado = async (referencia: string, checkedAt: Date | null) => {
      const o = await compraDePrueba(db, { studentId: ana, now: min(-10), minutos: 10, pendiente: { referencia }, lugar: null });
      await db.update(sale).set({ status: 'cancelada', closedAt: NOW }).where(eq(sale.id, o.saleId));
      await db
        .update(payment)
        .set({ status: 'vencido', closedAt: NOW, gatewayState: checkedAt ? 'sin_respuesta' : 'en_proceso', checkedAt })
        .where(eq(payment.id, o.paymentId));
      return o.paymentId;
    };
    for (let i = 0; i < 10; i++) await marcado(`ch_mudo_${i}`, NOW);
    const nulo = await marcado('ch_nulo', null);
    pasarela.consultarCobro.mockImplementation(async ({ referencia }) => {
      if (referencia !== 'ch_nulo') throw new PasarelaLentaError(10_000);
      return cobroEs({ estado: 'en_proceso', referencia });
    });
    const consultados = () => pasarela.consultarCobro.mock.calls.map(([q]) => q.referencia);
    // Primera vuelta: el nulo primero (contesta), y el primer mudo corta la vuelta.
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(1);
    expect(consultados()).toEqual(['ch_nulo', expect.stringMatching(/^ch_mudo_/)]);
    expect(await pago(nulo)).toMatchObject({ gatewayState: 'en_proceso', checkedAt: min(10) });
    // Ya con su hora entra a la rueda: en las 9 vueltas siguientes va un mudo por vuelta, y el nulo no se repite.
    for (let m = 11; m <= 19; m++) await runPagosTick(db, min(m));
    expect(consultados().filter((r) => r === 'ch_nulo')).toHaveLength(1);
    expect(new Set(consultados()).size).toBe(11);
  });
  // Revisión de N2: una consulta pagada que no se pudo aplicar no avanza el `checked_at` del pago; sin el filtro de `vencer`
  // y `lugares`, `seguimiento` la volvía a pedir (y a aplicar, sin las esperas de `avisos`) cada minuto.
  it('una consulta pagada que no se pudo aplicar no se vuelve a pedir: la aplica `avisos` a su hora y ya no se sigue', async () => {
    const c = await cerrada('sin_respuesta');
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents, cobradoEn: min(5) }));
    h.fallaAplicar = new Error('se rompió');
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(1);
    expect(await pago(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta', checkedAt: NOW }); // no avanzó
    for (const m of [11, 12, 14]) expect((await runPagosTick(db, min(m))).seguimiento).toBe(0);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    // A los 5 minutos de su error, `avisos` la vuelve a aplicar (y la confirma con la pasarela): queda pagado y ya no se sigue.
    await runPagosTick(db, min(15));
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
    expect(await pago(c.paymentId)).toMatchObject({ status: 'pagado' });
    expect(await db.select({ id: studentPackage.id }).from(studentPackage)).toHaveLength(1);
    expect((await runPagosTick(db, min(25))).seguimiento).toBe(0);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
  });
  // Decisión 19 (K2): la pasarela lo da por pagado pero no cuadra; su consulta queda procesada (`no_cuadra`) y el pago
  // sigue vencido y marcado. `consultarPago` anota su hora: se sigue cada 10 minutos, no cada minuto.
  it('una consulta pagada que no cuadró: el pago se sigue cada 10 minutos, no cada minuto', async () => {
    const c = await cerrada('sin_respuesta');
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents - 100, cobradoEn: min(5) }));
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(1);
    expect(await pago(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta', checkedAt: min(10) });
    for (const m of [11, 12, 15]) expect((await runPagosTick(db, min(m))).seguimiento).toBe(0);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect((await runPagosTick(db, min(20))).seguimiento).toBe(1);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
    expect(await pago(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta', checkedAt: min(20) });
  });
});

describe('la red del reloj de reservas (caso 24)', () => {
  it('con el reloj de pagos parado, el lugar se suelta pasados 2 minutos de su hora y se ofrece a la fila', async () => {
    const c = await nueva();
    const cris = await llenaConFila();
    expect((await runBookingTick(db, min(2))).apartados).toBe(0);
    expect(await ofertas()).toEqual([]);
    const vuelta = await runBookingTick(db, new Date(min(2).getTime() + 1));
    expect(vuelta.apartados).toBe(1);
    expect(await estadoLugar(c.holdId!)).toEqual({ status: 'vencido', closeReason: 'tiempo' });
    expect(await ofertas()).toEqual([{ studentId: cris, reformerId: studio.reformers[2].id }]);
    expect(vuelta.lugares).toBe(0); // lo ofreció `apartados` al cerrarlo, no el paso de ofertas que corre detrás
  });
});
