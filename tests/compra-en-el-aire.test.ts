import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, payment, sale } from '@/db/schema';
import { empezarCompra, reintentarCobro } from '@/lib/compra/empezar';
import { compraParaAlumna } from '@/lib/compra/leer';
import { revisarCompra } from '@/lib/compra/revisar';
import { runPagosTick } from '@/lib/pagos/reloj';
import { CobroEnProcesoError, PasarelaLentaError } from '@/lib/pagos/tipos';
import { inBookingTx } from '@/lib/booking/core';
import { sacarReformerEnTx } from '@/lib/booking/reformer-fuera';
import { addDays, studioDate } from '@/lib/booking/time';
import { miLugarEnPago } from '@/lib/compra/lugar';
import { SISTEMA, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { cobroEs } from './helpers/avisos';
import { compraDePrueba, tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { intentoDePrueba } from './helpers/dinero-filas';
import { nuevoConductorFalso } from './helpers/pagos-falso';

/* R34 y R35 (revisión de Fable de la rama de las pantallas): con un pago que puede estar en el banco no se abre otro cobro ni
 * se vence sin preguntar, y la compra dice «Confirmando» hasta que la pasarela lo aclare. */

vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));
const reloj = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (original) => {
  const real = await original<typeof import('@/lib/pagos/conductores')>();
  return { ...real, conductorDe: (...a: Parameters<typeof real.conductorDe>) => (reloj.conductor as ReturnType<typeof real.conductorDe>) ?? real.conductorDe(...a) };
});

const MIN = 60_000;
let db: Db;
let ana: string;
let studio: Studio;
let now: Date;
const en = (ms: number) => new Date(now.getTime() + ms);
beforeEach(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  reloj.conductor = null;
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  now = new Date();
});
afterEach(() => vi.unstubAllEnvs());

const pagosDe = async (saleId: string) => (await db.select().from(payment).where(eq(payment.saleId, saleId)).orderBy(payment.createdAt)).map((p) => [p.status, p.gatewayState]);
const estadoDe = async (saleId: string, ms: number) => (await compraParaAlumna(db, ana, saleId, en(ms)))?.vista.estado;

/** P1 con su pieza enseñada y un rechazo anotado. */
async function rechazada(gatewayState: 'rechazado' | 'en_proceso' | 'sin_respuesta' = 'rechazado') {
  const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_p1' } });
  await db.update(payment).set({ failureCode: 'fondos', gatewayState }).where(eq(payment.id, c.paymentId));
  await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, failureCode: 'fondos', createdAt: now });
  return c;
}
async function pedido(typeKey: string) {
  const t = await tipoDe(db, typeKey);
  return { ventaId: randomUUID(), typeId: t.id, vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays } };
}

describe('«Intentar otra vez» con el pago anterior quizá en el banco (R34)', () => {
  it.each(['rechazado', 'en_proceso', 'sin_respuesta'] as const)('anotado %s y la pasarela dice en proceso: no lo vence ni abre otro', async (anotado) => {
    const c = await rechazada(anotado);
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_p1' }));
    expect(await reintentarCobro(db, ana, c.saleId, en(1000), { conductor: pasarela })).toEqual({ abierta: false });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await pagosDe(c.saleId)).toEqual([['pendiente', 'en_proceso']]);
    expect(await estadoDe(c.saleId, 2000)).toBe('confirmando');
  });

  it('la pasarela no contesta: no lo vence ni abre otro', async () => {
    const c = await rechazada();
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    expect(await reintentarCobro(db, ana, c.saleId, en(1000), { conductor: pasarela })).toEqual({ abierta: false });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(await pagosDe(c.saleId)).toEqual([['pendiente', 'sin_respuesta']]);
  });

  it('la pasarela dice pagado: se aplica y no abre otro', async () => {
    const c = await rechazada();
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_p1', montoCents: c.totalCents, moneda: 'MXN', cobradoEn: en(500) }));
    expect(await reintentarCobro(db, ana, c.saleId, en(1000), { conductor: pasarela })).toEqual({ abierta: false });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect((await pagosDe(c.saleId)).map(([s]) => s)).toEqual(['pagado']);
  });

  it('carrera: el aviso de en proceso llega entre la consulta y el candado', async () => {
    const c = await rechazada();
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_p1', codigoFallo: 'fondos' }));
    // `conductorParaCobrar`/capacidades se leen antes; el aviso se cuela al abrir la transacción de vencer (después de la de la consulta).
    const real = db.transaction.bind(db);
    let n = 0;
    const espia = vi.spyOn(db, 'transaction').mockImplementation((async (...a: Parameters<typeof real>) => {
      if (++n === 2) await db.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, c.paymentId));
      return real(...a);
    }) as typeof db.transaction);
    const r = await reintentarCobro(db, ana, c.saleId, en(1000), { conductor: pasarela });
    espia.mockRestore();
    expect(n).toBeGreaterThanOrEqual(2);
    expect(r).toEqual({ abierta: false });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(await pagosDe(c.saleId)).toEqual([['pendiente', 'en_proceso']]);
  });

  it('rechazado y vivo, y la cancelación se confirma: abre el nuevo y no pasa por «Confirmando»', async () => {
    const c = await rechazada();
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_p1', codigoFallo: 'fondos' }));
    expect(await reintentarCobro(db, ana, c.saleId, en(1000), { conductor: pasarela })).toEqual({ abierta: true });
    expect(pasarela.crearCobro).toHaveBeenCalledTimes(1);
    expect(await pagosDe(c.saleId)).toEqual([['vencido', 'rechazado'], ['pendiente', null]]);
    expect(await estadoDe(c.saleId, 2000)).toBe('por_pagar_sin_lugar');
  });

  it('el cobro anterior ya murió y cancelarlo da false: la consulta lo aclara y abre el nuevo', async () => {
    const c = await rechazada();
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'fallido', referencia: 'ch_p1', codigoFallo: 'fondos' }));
    pasarela.cancelarCobro.mockResolvedValue(false);
    expect(await reintentarCobro(db, ana, c.saleId, en(1000), { conductor: pasarela })).toEqual({ abierta: true });
    expect(await estadoDe(c.saleId, 2000)).toBe('por_pagar_sin_lugar');
  });
});

describe('la cancelación del anterior no se confirma (R34 y R35)', () => {
  async function sinConfirmarCancelacion() {
    const c = await rechazada();
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_p1', codigoFallo: 'fondos' }));
    pasarela.cancelarCobro.mockRejectedValue(new CobroEnProcesoError('ch_p1'));
    expect(await reintentarCobro(db, ana, c.saleId, en(1000), { conductor: pasarela })).toEqual({ abierta: false });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(await estadoDe(c.saleId, 2000)).toBe('confirmando');
    return { c, pasarela };
  }

  it('ni otro toque, ni «la misma compra», ni el reloj piden el cobro nuevo', async () => {
    const { c, pasarela } = await sinConfirmarCancelacion();
    expect(await reintentarCobro(db, ana, c.saleId, en(3000), { conductor: pasarela })).toEqual({ abierta: false });
    expect(await empezarCompra(db, ana, await pedido('12'), en(4000), { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: c.saleId });
    reloj.conductor = pasarela;
    await runPagosTick(db, en(5 * MIN));
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(await estadoDe(c.saleId, 5 * MIN)).toBe('confirmando');
  });

  it('«revisar» pregunta por el anterior y, confirmada su cancelación, deja de confirmar y «Intentar otra vez» abre el pago', async () => {
    const { c, pasarela } = await sinConfirmarCancelacion();
    expect((await revisarCompra(db, ana, c.saleId, en(12_000), { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    pasarela.cancelarCobro.mockResolvedValue(true);
    expect((await revisarCompra(db, ana, c.saleId, en(23_000), { conductor: pasarela }))?.vista.estado).toBe('sin_abrir');
    expect(await reintentarCobro(db, ana, c.saleId, en(24_000), { conductor: pasarela })).toEqual({ abierta: true });
    expect(pasarela.crearCobro).toHaveBeenCalledTimes(1);
    expect(await estadoDe(c.saleId, 25_000)).toBe('por_pagar_sin_lugar');
  });

  it('el anterior sí se cobró: «revisar» lo aplica y la compra queda pagada, con un solo cobro', async () => {
    const { c, pasarela } = await sinConfirmarCancelacion();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_p1', montoCents: c.totalCents, moneda: 'MXN', cobradoEn: en(9000) }));
    expect((await revisarCompra(db, ana, c.saleId, en(12_000), { conductor: pasarela }))?.vista.estado).toBe('pagada_sin_clase');
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });

  it('con el nuevo ya abierto (compra de antes del arreglo), «revisar» pregunta por los dos, uno por turno', async () => {
    const { c, pasarela } = await sinConfirmarCancelacion();
    await db.update(payment).set({ providerRef: 'ch_p2' }).where(eq(payment.status, 'pendiente'));
    pasarela.consultarCobro.mockClear();
    await revisarCompra(db, ana, c.saleId, en(12_000), { conductor: pasarela });
    await revisarCompra(db, ana, c.saleId, en(13_000), { conductor: pasarela });
    expect(pasarela.consultarCobro.mock.calls.map(([x]) => x.referencia).sort()).toEqual(['ch_p1', 'ch_p2']);
  });
});

describe('el reloj vence la compra (R34)', () => {
  it('el pago pasa a en proceso entre la consulta y el candado, dentro de la gracia: esta vuelta no la vence', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, minutos: 0, pendiente: { referencia: 'ch_p1' } });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_p1' }));
    reloj.conductor = pasarela;
    const real = db.transaction.bind(db);
    let consultada = false;
    const espia = vi.spyOn(db, 'transaction').mockImplementation((async (...a: Parameters<typeof real>) => {
      // La primera transacción tras la consulta la anota; la siguiente es la que vence.
      if (consultada) await db.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, c.paymentId));
      else consultada = pasarela.consultarCobro.mock.calls.length > 0;
      return real(...a);
    }) as typeof db.transaction);
    await runPagosTick(db, en(30_000));
    espia.mockRestore();
    expect(await pagosDe(c.saleId)).toEqual([['pendiente', 'en_proceso']]);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect((await db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId)))[0].status).toBe('abierta');
  });
});

describe('su reformer salió de uso y su lugar pasó a otro', () => {
  it('«Regresar» y «Continuar» con el reformer que ahora tiene: la misma compra, sin cancelar su cobro ni abrir otro', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const [{ startsAt }] = await db.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, cls));
    const con = async (reformerId: string) => {
      const p = await pedido('12');
      return { ...p, classId: cls, reformerId, vio: { ...p.vio, startsAt: startsAt.toISOString() } };
    };
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente' }));
    const p = await con(studio.reformers[0].id);
    expect((await empezarCompra(db, ana, p, now, { conductor: pasarela })).ok).toBe(true);
    await inBookingTx(db, (tx) => sacarReformerEnTx(tx, SISTEMA, studio.reformers[0].id, en(MIN)));
    const nuevo = (await miLugarEnPago(db, ana))!.lugar.reformerId;
    expect(nuevo).not.toBe(p.reformerId);
    expect(await empezarCompra(db, ana, await con(nuevo), en(2 * MIN), { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    // El que ya no tiene, sí es la suya (lo que pidió al empezar); otro distinto, no.
    expect(await empezarCompra(db, ana, p, en(2 * MIN), { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    expect(pasarela.crearCobro).toHaveBeenCalledTimes(1);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    const otra = await con(studio.reformers.find((x) => x.id !== nuevo && x.id !== p.reformerId)!.id);
    expect(await empezarCompra(db, ana, otra, en(2 * MIN), { conductor: pasarela })).toMatchObject({ ok: true, saleId: otra.ventaId });
  });
});

describe('cambiar de paquete (R34)', () => {
  it('la compra anterior se consultó sin pagar, pero su cancelación sale en proceso: la nueva no abre cobro y la lleva a la que se confirma', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_p1' } });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_p1' }));
    pasarela.cancelarCobro.mockRejectedValue(new CobroEnProcesoError('ch_p1'));
    const p = await pedido('3');
    expect(await empezarCompra(db, ana, p, en(1000), { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: c.saleId });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(await estadoDe(c.saleId, 2000)).toBe('confirmando');
    // Aclarada, la misma compra nueva abre su cobro.
    pasarela.cancelarCobro.mockResolvedValue(true);
    expect(await empezarCompra(db, ana, p, en(20_000), { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    expect(await db.select({ id: sale.id }).from(sale).where(eq(sale.status, 'abierta'))).toHaveLength(1);
  });
});

describe('la compra anterior nunca abrió su cobro: sin referencia, nunca se le enseñó y no pudo pagarse (F1b)', () => {
  /** A sin referencia con la pasarela caída, y «Continuar» con el paquete B. */
  async function conCaida() {
    const a = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: {} });
    const pasarela = nuevoConductorFalso();
    const cae = () => Promise.reject(new PasarelaLentaError(10_000));
    pasarela.consultarCobro.mockImplementation(cae);
    pasarela.crearCobro.mockImplementation(cae);
    reloj.conductor = pasarela;
    const p = await pedido('3');
    const r = await empezarCompra(db, ana, p, en(1000), { conductor: pasarela });
    return { a, b: p.ventaId, r, pasarela };
  }

  it('la lleva a B, y el reloj abre B a los 3 minutos sin esperar a A', async () => {
    const { a, b, r, pasarela } = await conCaida();
    expect(r).toEqual({ ok: true, saleId: b, abierta: false });
    expect(await estadoDe(b, 2000)).toBe('sin_abrir');
    expect(await pagosDe(a.saleId)).toEqual([['vencido', 'sin_respuesta']]);
    pasarela.crearCobro.mockResolvedValue({ referencia: 'ch_b', pantalla: null } as never);
    await runPagosTick(db, en(4 * MIN));
    expect((await db.select().from(payment).where(eq(payment.saleId, b))).map((x) => [x.status, x.providerRef])).toEqual([['pendiente', 'ch_b']]);
  });
  it('tampoco la detiene al empezar otra más', async () => {
    const { pasarela } = await conCaida();
    const c = await pedido('ilimitado');
    expect(await empezarCompra(db, ana, c, en(60_000), { conductor: pasarela })).toEqual({ ok: true, saleId: c.ventaId, abierta: false });
  });
  it('pero no se da por muerta: sigue marcada, el reloj pregunta por ella y, si la pasarela dice pagada, se aplica', async () => {
    const { a, pasarela } = await conCaida();
    await runPagosTick(db, en(12 * MIN));
    expect(await pagosDe(a.saleId)).toEqual([['vencido', 'sin_respuesta']]);
    const total = (await db.select({ t: payment.amountCents }).from(payment).where(eq(payment.id, a.paymentId)))[0].t;
    pasarela.consultarCobro.mockImplementation((async (q: { pagoId: string }) => (q.pagoId === a.paymentId ? cobroEs({ estado: 'pagado', referencia: 'ch_a', montoCents: total }) : cobroEs({ estado: 'no_existe' }))) as never);
    await runPagosTick(db, en(24 * MIN));
    expect((await pagosDe(a.saleId))[0][0]).toBe('pagado');
  });
  it('si la pasarela halla su cobro y está en proceso, sí se espera: confirmando con A', async () => {
    const { a, pasarela } = await conCaida();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: undefined }));
    await runPagosTick(db, en(12 * MIN));
    pasarela.crearCobro.mockClear();
    expect(await empezarCompra(db, ana, await pedido('ilimitado'), en(13 * MIN), { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: a.saleId });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });
});
