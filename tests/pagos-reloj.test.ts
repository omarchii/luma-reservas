import { eq, isNull } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, gatewayEvent, moneyReview, payment, receipt, refund, sale, studentPackage } from '@/db/schema';
import type * as CorreoRecibo from '@/lib/compra/correo-recibo';
import type * as Candados from '@/lib/dinero/candados';
import type * as Pie from '@/lib/email/footer';
import type * as Revisar from '@/lib/dinero/revisar';
import { aRevisarTx, yaLoRevise } from '@/lib/dinero/revisar';
import type * as Aplicar from '@/lib/pagos/aplicar';
import { NOTAS_AVISO } from '@/lib/pagos/aplicar';
import { recibirAviso } from '@/lib/pagos/aviso';
import type * as Conductores from '@/lib/pagos/conductores';
import { conductorDe } from '@/lib/pagos/conductores';
import { vuelveDePagar } from '@/lib/compra/volver';
import { mandarRecibosPendientes } from '@/lib/compra/correo-recibo';
import { sendEmail } from '@/lib/email';
import { loadEmailFooter } from '@/lib/email/footer';
import { TOPE_POR_VUELTA, claimPagosTick, direccionDeCompra, runPagosTick, startPagosClock, stopPagosClock } from '@/lib/pagos/reloj';
import { PasarelaLentaError } from '@/lib/pagos/tipos';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { avisoDe, cobroEs } from './helpers/avisos';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, reembolsoPasarelaDePrueba, ventaAbiertaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * El reloj de pagos (spec del dinero, §7, «Reloj de pagos»; plan del 3a, Ajustes S5): vencer, pagos sin referencia, reembolsos
 * pendientes y avisos sin aplicar, cada uno con su tope por vuelta. La pasarela es la falsa; un `Error` en
 * `h.conductor` hace que `conductorDe` lance (variables mal puestas).
 */
const h = vi.hoisted(() => ({ conductor: null as unknown, fallaAplicar: null as unknown, fallaVenta: null as unknown, fallaRecibos: null as unknown }));
/* Los correos no salen: `sendEmail` es un espía (lo usa el paso `recibos`, y los avisos de la compra). */
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}) }));
/* `loadEmailFooter` tal cual, para contar cuántas veces se lee el pie en una vuelta. */
vi.mock('@/lib/email/footer', async (importOriginal) => {
  const real = await importOriginal<typeof Pie>();
  return { ...real, loadEmailFooter: vi.fn(real.loadEmailFooter) };
});
/* `h.fallaRecibos`: el siguiente `mandarRecibosPendientes` lanza eso, una sola vez (el paso `recibos` se cae). */
vi.mock('@/lib/compra/correo-recibo', async (importOriginal) => {
  const real = await importOriginal<typeof CorreoRecibo>();
  return {
    ...real,
    mandarRecibosPendientes: vi.fn(async (...args: Parameters<typeof real.mandarRecibosPendientes>) => {
      const falla = h.fallaRecibos;
      h.fallaRecibos = null;
      if (falla) throw falla;
      return real.mandarRecibosPendientes(...args);
    }),
  };
});
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  const dar = () => {
    if (h.conductor instanceof Error) throw h.conductor;
    return h.conductor;
  };
  return { ...real, conductorDe: vi.fn(dar), conductorParaCobrar: vi.fn(dar) };
});
/* `h.fallaAplicar`: la siguiente `aplicarAvisoTx` lanza eso (una falla del programa), una sola vez. */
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
/* `h.fallaVenta`: el siguiente `bloquearVentas` lanza eso, una sola vez (la transacción de vencer una venta se cae). */
vi.mock('@/lib/dinero/candados', async (importOriginal) => {
  const real = await importOriginal<typeof Candados>();
  return {
    ...real,
    bloquearVentas: vi.fn(async (...args: Parameters<typeof real.bloquearVentas>) => {
      const falla = h.fallaVenta;
      h.fallaVenta = null;
      if (falla) throw falla;
      return real.bloquearVentas(...args);
    }),
  };
});
/* `aRevisarTx` tal cual; una prueba le hace decir `false` (otra vuelta ya la anotó). */
vi.mock('@/lib/dinero/revisar', async (importOriginal) => {
  const real = await importOriginal<typeof Revisar>();
  return { ...real, aRevisarTx: vi.fn(real.aRevisarTx) };
});

const NOW = at('2026-11-23', '10:00');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);
const HORA = 3_600_000;
let db: Db;
let ana: string;
let pasarela: ConductorFalso;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  pasarela = nuevoConductorFalso();
  h.conductor = pasarela;
  h.fallaAplicar = null;
  h.fallaVenta = null;
  h.fallaRecibos = null;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Una venta en línea que vence a las 10:00 (`NOW`), con su pago pendiente con referencia `ch_1` (u otra), o sin pago. */
async function vence(opts: { sinPago?: boolean; referencia?: string } = {}) {
  const pendiente = opts.sinPago ? undefined : { referencia: opts.referencia ?? 'ch_1' };
  const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: min(-30), pendiente });
  return { ...v, paymentId: v.paymentId! };
}
const ventas = () => db.select({ status: sale.status, closedAt: sale.closedAt }).from(sale);

describe('vencer (spec §7, «Ventas abiertas vencidas»; plan del 3a, Ajustes S5)', () => {
  it('antes de su hora no la toca ni pregunta', async () => {
    await vence();
    expect((await runPagosTick(db, min(-1))).vencer).toBe(0);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await ventas()).toEqual([{ status: 'abierta', closedAt: null }]);
  });

  it('sin pagos: la vence a su hora', async () => {
    await vence({ sinPago: true });
    expect((await runPagosTick(db, NOW)).vencer).toBe(1);
    expect(await ventas()).toEqual([{ status: 'vencida', closedAt: NOW }]);
  });

  it('con su pago pendiente sin pagar: pregunta, vence venta y pago, y cancela su cobro después', async () => {
    const v = await vence();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_1' }));
    expect((await runPagosTick(db, NOW)).vencer).toBe(1);
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: 'ch_1', pagoId: v.paymentId });
    expect(await db.select({ status: payment.status, closedAt: payment.closedAt }).from(payment)).toEqual([{ status: 'vencido', closedAt: NOW }]);
    expect(await ventas()).toEqual([{ status: 'vencida', closedAt: NOW }]);
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_1');
  });

  // Hallazgo de Fable (F1): el pago vence marcado `sin_respuesta` en la misma transacción que lo vence. Mientras su
  // cancelación tarda (o si el proceso muere ahí) nadie lo lee como «cancelación confirmada»; la marca se va solo con el
  // true de la pasarela.
  it('el pago vence marcado mientras su cobro se cancela; la marca se va al confirmarse', async () => {
    const v = await vence();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_1' }));
    let durante: string | null | undefined;
    pasarela.cancelarCobro.mockImplementationOnce(async () => {
      durante = (await db.select({ g: payment.gatewayState }).from(payment).where(eq(payment.id, v.paymentId)))[0].g;
      return true;
    });
    expect((await runPagosTick(db, NOW)).vencer).toBe(1);
    expect(durante).toBe('sin_respuesta');
    expect(await db.select({ status: payment.status, gatewayState: payment.gatewayState }).from(payment)).toEqual([{ status: 'vencido', gatewayState: 'no_pagado' }]);
  });

  it('un pago sin referencia vence sin marca: nunca enseñó la pieza', async () => {
    await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: min(-30), pendiente: {} });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'no_existe' }));
    expect((await runPagosTick(db, NOW)).vencer).toBe(1);
    expect(await db.select({ status: payment.status, gatewayState: payment.gatewayState }).from(payment)).toEqual([{ status: 'vencido', gatewayState: 'no_pagado' }]);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  it('la pasarela dice que sí se pagó: lo aplica como un aviso y no la vence', async () => {
    const v = await vence();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: v.totalCents, cobradoEn: min(-1) }));
    expect((await runPagosTick(db, NOW)).vencer).toBe(0);
    expect(await db.select({ status: sale.status }).from(sale)).toEqual([{ status: 'pagada' }]);
    expect(await db.select({ eventId: gatewayEvent.eventId, result: gatewayEvent.result }).from(gatewayEvent)).toEqual([{ eventId: `consulta:${v.paymentId}`, result: 'aplicado' }]);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  it.each([
    ['la pasarela no contesta', () => pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000))],
    ['el cobro sigue en proceso', () => pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' }))],
  ])('%s: espera hasta 2 minutos después de su hora y luego la vence', async (_, preparar) => {
    await vence();
    preparar();
    expect((await runPagosTick(db, min(1))).vencer).toBe(0);
    expect(await db.select({ status: sale.status }).from(sale)).toEqual([{ status: 'abierta' }]);
    expect((await runPagosTick(db, min(2))).vencer).toBe(1);
    expect(await db.select({ status: payment.status }).from(payment)).toEqual([{ status: 'vencido' }]);
  });

  it('dice pagado pero no cuadra: pasados sus 2 minutos la vence igual, y la consulta queda por revisar', async () => {
    await vence();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: 100 }));
    expect((await runPagosTick(db, min(1))).vencer).toBe(0);
    expect((await runPagosTick(db, min(2))).vencer).toBe(1);
    expect(await db.select({ status: sale.status }).from(sale)).toEqual([{ status: 'vencida' }]);
    expect(await db.select({ result: gatewayEvent.result }).from(gatewayEvent)).toEqual([{ result: 'no_cuadra' }]);
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'aviso_no_cuadra' }]);
  });

  it('tope por vuelta: 20, y las demás en la siguiente', async () => {
    for (let i = 0; i < TOPE_POR_VUELTA + 5; i++) await vence({ sinPago: true });
    expect((await runPagosTick(db, NOW)).vencer).toBe(20);
    expect((await runPagosTick(db, min(1))).vencer).toBe(5);
  });

  it('con la pasarela caída, después de la primera falla pasajera ya no pregunta en esa vuelta (revisión del dinero, 9)', async () => {
    await vence({ referencia: 'ch_a' });
    await vence({ referencia: 'ch_b' });
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    expect((await runPagosTick(db, min(1))).vencer).toBe(0); // las dos en su gracia; la segunda, sin preguntar
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect((await runPagosTick(db, min(2))).vencer).toBe(2); // fuera de la gracia vencen las dos, con una sola pregunta
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
  });

  it('si vencer una venta falla por un error del programa, se anota y siguen las demás (revisión de E5)', async () => {
    await vence({ sinPago: true });
    await vence({ sinPago: true });
    h.fallaVenta = new Error('se rompió');
    expect((await runPagosTick(db, NOW)).vencer).toBe(1);
    expect((await ventas()).map((v) => v.status).sort()).toEqual(['abierta', 'vencida']);
    expect(console.error).toHaveBeenCalledWith('[pagos] no se pudo vencer la venta', expect.any(Error));
    expect((await runPagosTick(db, min(1))).vencer).toBe(1);
    expect((await ventas()).map((v) => v.status)).toEqual(['vencida', 'vencida']);
  });

  it('si vencer una venta falla por una falla pasajera, deja la vuelta (revisión de E5)', async () => {
    await vence({ sinPago: true });
    await vence({ sinPago: true });
    h.fallaVenta = Object.assign(new Error('conexión'), { code: 'ECONNRESET' });
    expect((await runPagosTick(db, NOW)).vencer).toBe(0);
    expect((await ventas()).map((v) => v.status)).toEqual(['abierta', 'abierta']);
  });

  it('la vuelta que se corta por fallas pasajeras se anota una vez, aunque sean varios pasos; una vuelta sana, nada', async () => {
    const CORTE = '[pagos] una vuelta del reloj se cortó por una falla pasajera: lo que falta va en la siguiente';
    const cortes = () => vi.mocked(console.error).mock.calls.filter(([t]) => t === CORTE);
    await vence({ sinPago: true });
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: min(-11), pendiente: { referencia: 'ch_dev' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId!, now: min(-10) });
    await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId!, montoCents: 50000, now: min(-10) });
    h.fallaVenta = Object.assign(new Error('conexión'), { code: 'ECONNRESET' });
    pasarela.consultarReembolso.mockRejectedValue(new PasarelaLentaError(10_000));
    pasarela.reembolsar.mockRejectedValue(new PasarelaLentaError(10_000));
    await runPagosTick(db, NOW);
    expect(pasarela.consultarReembolso.mock.calls.length + pasarela.reembolsar.mock.calls.length).toBe(1);
    expect(cortes()).toEqual([[CORTE]]); // sin el error ni ids
    pasarela.consultarReembolso.mockResolvedValue({ estado: 'pendiente', referencia: 're_1', codigoFallo: null });
    pasarela.reembolsar.mockResolvedValue({ estado: 'pendiente', referencia: 're_1', codigoFallo: null });
    await runPagosTick(db, min(1));
    expect(cortes()).toHaveLength(1);
  });

  it('si cancelar un cobro falla después de vencer, la vuelta sigue con las demás (revisión del dinero, 8)', async () => {
    await vence({ referencia: 'ch_a' });
    await vence({ referencia: 'ch_b' });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente' }));
    // Primero el conductor de la pregunta; luego el de la primera cancelación lanza (variables mal puestas).
    vi.mocked(conductorDe)
      .mockImplementationOnce(() => pasarela)
      .mockImplementationOnce(() => {
        throw new Error('PAYMENTS_PROVIDER no válido');
      });
    expect((await runPagosTick(db, NOW)).vencer).toBe(2);
    expect(await ventas()).toEqual([
      { status: 'vencida', closedAt: NOW },
      { status: 'vencida', closedAt: NOW },
    ]);
    expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(1);
    // Hallazgo de Fable (F1): el que no se pudo cancelar (como si el proceso muriera ahí) se queda marcado para
    // `seguimiento`; el que la pasarela canceló, ya no.
    expect((await db.select({ gatewayState: payment.gatewayState }).from(payment)).map((x) => x.gatewayState).sort()).toEqual(['no_pagado', 'sin_respuesta']);
  });

  it('dice pagado pero la consulta no se pudo aplicar: no vence, y la vuelve a aplicar el paso de avisos con sus esperas (revisión del dinero, 11)', async () => {
    const v = await vence();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: v.totalCents, cobradoEn: min(-1) }));
    h.fallaAplicar = new Error('se rompió');
    expect((await runPagosTick(db, min(5))).vencer).toBe(0);
    expect(await db.select({ eventId: gatewayEvent.eventId, result: gatewayEvent.result, nextTryAt: gatewayEvent.nextTryAt }).from(gatewayEvent)).toEqual([
      { eventId: `consulta:${v.paymentId}`, result: 'error', nextTryAt: min(10) },
    ]);
    // La siguiente vuelta ya no la toma: ni pregunta ni vence, y no ocupa el tope.
    expect((await runPagosTick(db, min(6))).vencer).toBe(0);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await ventas()).toEqual([{ status: 'abierta', closedAt: null }]);
    // A su hora, el paso `avisos` la vuelve a aplicar.
    await runPagosTick(db, min(10));
    expect(await db.select({ status: sale.status }).from(sale)).toEqual([{ status: 'pagada' }]);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
  });

  it('una venta con su consulta en error esperando su hora: no se pregunta ni se vence', async () => {
    const v = await vence();
    const consulta = avisoDe({ eventoId: `consulta:${v.paymentId}`, tipo: 'cobro.pagado', referencia: 'ch_1', pagoId: v.paymentId, montoCents: v.totalCents });
    await avisoGuardadoDePrueba(db, {
      tipo: 'cobro.pagado', eventoId: consulta.eventoId, raw: { lumaConsulta: JSON.parse(JSON.stringify(consulta)) }, result: 'error', attempts: 2, nextTryAt: min(30), receivedAt: min(-5),
    });
    expect((await runPagosTick(db, min(3))).vencer).toBe(0);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await ventas()).toEqual([{ status: 'abierta', closedAt: null }]);
  });

  it('Gerencia cerró a mano un aviso en error de este pago: al preguntar antes de vencer, no vuelve a entregar (spec §7, paso 5)', async () => {
    const v = await vence();
    const ev = await avisoGuardadoDePrueba(db, { tipo: 'cobro.pagado', result: 'error', attempts: 1, nextTryAt: min(5), paymentId: v.paymentId, receivedAt: min(-5) });
    await db.transaction((tx) => aRevisarTx(tx, { kind: 'aviso_error', gatewayEventId: ev }));
    const [cosa] = await db.select().from(moneyReview);
    await yaLoRevise(db, await makeEquipo(db, 'duena'), { id: cosa.id, nota: 'Se le dio su paquete a mano' }, min(-1));
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: v.totalCents, cobradoEn: min(-6) }));
    expect((await runPagosTick(db, min(2))).vencer).toBe(1);
    expect(
      await db.select({ result: gatewayEvent.result, note: gatewayEvent.note }).from(gatewayEvent).where(eq(gatewayEvent.eventId, `consulta:${v.paymentId}`)),
    ).toEqual([{ result: 'no_cuadra', note: NOTAS_AVISO.resueltoAMano }]);
    expect(await db.select().from(studentPackage)).toEqual([]);
    expect((await db.select({ kind: moneyReview.kind }).from(moneyReview)).map((x) => x.kind).sort()).toEqual(['aviso_error', 'aviso_no_cuadra']);
  });
});

describe('sin_referencia (spec §7, «Pagos sin referencia»)', () => {
  /** Una venta que vence en 30 min, con su pago pendiente sin referencia (la transacción que la anota se cayó). */
  const sinRef = async (minutos = 30) => {
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos, now: NOW, pendiente: {} });
    return { ...v, paymentId: v.paymentId! };
  };

  it('a los 2 minutos lo vuelve a pedir, con la misma clave y la dirección de la compra', async () => {
    const v = await sinRef();
    expect((await runPagosTick(db, min(1))).sin_referencia).toBe(0);
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect((await runPagosTick(db, min(2))).sin_referencia).toBe(1);
    expect(pasarela.crearCobro).toHaveBeenCalledWith(expect.objectContaining({ pagoId: v.paymentId, volverA: direccionDeCompra(v.saleId) }));
    expect(await db.select({ providerRef: payment.providerRef }).from(payment)).toEqual([{ providerRef: `ch_${v.paymentId.slice(0, 8)}` }]);
  });

  it('la dirección de la compra es la de la app de la alumna (3b: /compra/[id]), con «vuelve de pagar»', () => {
    expect(direccionDeCompra('abc', { ALUMNA_HOST: 'reservas.lumapilates.mx' })).toBe('https://reservas.lumapilates.mx/compra/abc?volvio=1');
    expect(direccionDeCompra('abc', { NODE_ENV: 'test' })).toBe('http://reservas.localhost:3000/compra/abc?volvio=1');
    expect(vuelveDePagar(new URL(direccionDeCompra('abc')).searchParams)).toBe(true);
  });

  it('una venta que ya no espera no se cobra', async () => {
    await sinRef(3);
    expect((await runPagosTick(db, min(5))).sin_referencia).toBe(0);
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });

  it('la pasarela no contesta: deja la vuelta', async () => {
    await sinRef();
    await sinRef();
    pasarela.crearCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    expect((await runPagosTick(db, min(2))).sin_referencia).toBe(0);
    expect(pasarela.crearCobro).toHaveBeenCalledTimes(1);
  });
});

describe('reembolsos (spec §7, «Reembolsos pendientes»)', () => {
  /** Una venta pagada en línea (`ch_1`, u otra) con un reembolso de $500 a la pasarela, pendiente desde `desde`. */
  async function reembolso(desde: Date, referencia?: string, refPago = 'ch_1') {
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: new Date(desde.getTime() - 60_000), pendiente: { referencia: refPago } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId!, now: desde });
    const refundId = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId!, montoCents: 50000, referencia, now: desde });
    return { ...v, refundId };
  }
  const reembolsos = () => db.select({ status: refund.status, providerRef: refund.providerRef }).from(refund);

  it('sin referencia, dentro de la ventana de la clave: a los 5 minutos lo vuelve a pedir con la misma clave', async () => {
    const r = await reembolso(min(-4));
    await runPagosTick(db, NOW);
    expect(pasarela.reembolsar).not.toHaveBeenCalled();
    pasarela.reembolsar.mockResolvedValue({ estado: 'pendiente', referencia: 'rf_1', codigoFallo: null });
    await runPagosTick(db, min(1));
    expect(pasarela.reembolsar).toHaveBeenCalledWith({ referenciaPago: 'ch_1', montoCents: 50000, reembolsoId: r.refundId });
    expect(await reembolsos()).toEqual([{ status: 'pendiente', providerRef: 'rf_1' }]);
  });

  it('con referencia: pregunta; si ya se hizo, queda hecho con su comprobante', async () => {
    await reembolso(min(-10), 'rf_1');
    pasarela.consultarReembolso.mockResolvedValue({ estado: 'hecho', referencia: 'rf_1', codigoFallo: null });
    expect((await runPagosTick(db, NOW)).reembolsos).toBe(1);
    expect(pasarela.consultarReembolso).toHaveBeenCalledWith({ referencia: 'rf_1' });
    expect(pasarela.reembolsar).not.toHaveBeenCalled();
    expect(await db.select({ status: refund.status, doneAt: refund.doneAt }).from(refund)).toEqual([{ status: 'hecho', doneAt: NOW }]);
    expect(await db.select({ prefix: receipt.prefix, number: receipt.number }).from(receipt).where(eq(receipt.kind, 'devolucion'))).toEqual([{ prefix: 'D-', number: 1 }]);
  });

  it('si no se pudo: fallido con su código, a «Por revisar»', async () => {
    const r = await reembolso(min(-10), 'rf_1');
    pasarela.consultarReembolso.mockResolvedValue({ estado: 'fallido', referencia: 'rf_1', codigoFallo: 'reembolso_rechazado' });
    await runPagosTick(db, NOW);
    expect(await db.select({ status: refund.status, failureCode: refund.failureCode }).from(refund)).toEqual([{ status: 'fallido', failureCode: 'reembolso_rechazado' }]);
    expect(await db.select({ kind: moneyReview.kind, causeId: moneyReview.causeId }).from(moneyReview)).toEqual([{ kind: 'reembolso_fallido', causeId: r.refundId }]);
  });

  it('pasada la ventana de la clave, primero lo busca por nuestro id: si existe, anota su referencia y no lo pide', async () => {
    const r = await reembolso(new Date(NOW.getTime() - 25 * HORA));
    pasarela.consultarReembolso.mockResolvedValue({ estado: 'pendiente', referencia: 'rf_9', codigoFallo: null });
    await runPagosTick(db, NOW);
    expect(pasarela.consultarReembolso).toHaveBeenCalledWith({ reembolsoId: r.refundId });
    expect(pasarela.reembolsar).not.toHaveBeenCalled();
    expect(await reembolsos()).toEqual([{ status: 'pendiente', providerRef: 'rf_9' }]);
  });

  it('pasada la ventana, si la pasarela no lo conoce, lo pide', async () => {
    const r = await reembolso(new Date(NOW.getTime() - 25 * HORA));
    await runPagosTick(db, NOW);
    expect(pasarela.reembolsar).toHaveBeenCalledWith({ referenciaPago: 'ch_1', montoCents: 50000, reembolsoId: r.refundId });
  });

  it('tres días sin respuesta: a «Por revisar» una vez, sin volver a pedirlo a ciegas', async () => {
    const r = await reembolso(new Date(NOW.getTime() - 3 * 24 * HORA - 60_000));
    await runPagosTick(db, NOW);
    await runPagosTick(db, min(1));
    expect(pasarela.consultarReembolso).toHaveBeenCalledWith({ reembolsoId: r.refundId });
    expect(pasarela.reembolsar).not.toHaveBeenCalled();
    expect(await db.select({ kind: moneyReview.kind, causeId: moneyReview.causeId }).from(moneyReview)).toEqual([{ kind: 'reembolso_sin_respuesta', causeId: r.refundId }]);
    expect(await db.select({ summary: auditLog.summary }).from(auditLog).where(eq(auditLog.action, 'venta.reembolso_sin_respuesta'))).toEqual([
      { summary: 'La pasarela no responde por la devolución de $500 a Ana: queda por revisar' },
    ]);
    // Ya revisada, no vuelve a entrar.
    const [cosa] = await db.select().from(moneyReview);
    await yaLoRevise(db, await makeEquipo(db, 'duena'), { id: cosa.id, nota: 'Se habló con la pasarela' }, min(1));
    await runPagosTick(db, min(2));
    expect(await db.select().from(moneyReview)).toHaveLength(1);
  });

  it('con 5 ya anotados que siguen sin respuesta, el sexto llega a «Por revisar» en la vuelta siguiente (revisión del dinero, 10)', async () => {
    for (let i = 0; i < 6; i++) await reembolso(new Date(NOW.getTime() - 3 * 24 * HORA - (i + 1) * 60_000), undefined, `ch_v${i}`);
    await runPagosTick(db, NOW);
    expect(await db.select().from(moneyReview)).toHaveLength(5);
    await runPagosTick(db, min(1));
    expect(await db.select().from(moneyReview)).toHaveLength(6);
  });

  it('si otra vuelta ya lo anotó en «Por revisar», no repite su frase (revisión del dinero, 13)', async () => {
    await reembolso(new Date(NOW.getTime() - 3 * 24 * HORA - 60_000));
    vi.mocked(aRevisarTx).mockResolvedValueOnce(false); // la otra vuelta lo anotó entre la lectura y el alta
    await runPagosTick(db, NOW);
    expect(pasarela.consultarReembolso).toHaveBeenCalledTimes(1); // el paso sí lo revisó
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'venta.reembolso_sin_respuesta'))).toEqual([]);
  });
});

describe('avisos (spec §7, pasos 4 y 5)', () => {
  /** Un aviso `otro` que no mueve dinero, guardado sin aplicar, con su `raw` como lo lee el conductor falso. */
  const otro = (n: number, extra: { result?: 'error'; attempts?: number; nextTryAt?: Date } = {}) => {
    const aviso = avisoDe({ eventoId: `ev-${n}`, tipo: 'otro', mueveDinero: false });
    return avisoGuardadoDePrueba(db, { eventoId: aviso.eventoId, raw: JSON.parse(JSON.stringify(aviso)), receivedAt: NOW, ...extra });
  };
  const sinAplicar = () => db.select().from(gatewayEvent).where(isNull(gatewayEvent.processedAt));

  it('uno sin aplicar se vuelve a aplicar a los 5 minutos de recibido', async () => {
    await otro(1);
    expect((await runPagosTick(db, min(4))).avisos).toBe(0);
    expect((await runPagosTick(db, min(5))).avisos).toBe(1);
    expect(await db.select({ result: gatewayEvent.result, processedAt: gatewayEvent.processedAt }).from(gatewayEvent)).toEqual([{ result: 'ignorado', processedAt: min(5) }]);
  });

  it('uno en error espera su hora', async () => {
    await otro(1, { result: 'error', attempts: 1, nextTryAt: min(30) });
    expect((await runPagosTick(db, min(29))).avisos).toBe(0);
    expect((await runPagosTick(db, min(30))).avisos).toBe(1);
    expect(await db.select({ result: gatewayEvent.result }).from(gatewayEvent)).toEqual([{ result: 'aplicado' }]);
  });

  it.each([
    ['la pasarela no lo confirmó (una falla que no es pasajera)', () => pasarela.consultarCobro.mockRejectedValueOnce(new Error('respuesta rara'))],
    ['el cobro seguía en proceso', () => pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' }))],
  ])('uno que se quedó con 500 sin anotarse (%s) se vuelve a aplicar a los 5 minutos (revisión de E3)', async (_, preparar) => {
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 60, now: NOW, pendiente: { referencia: 'ch_1' } });
    const aviso = avisoDe({ tipo: 'cobro.pagado', referencia: 'ch_1', pagoId: v.paymentId, montoCents: v.totalCents });
    preparar();
    expect(await recibirAviso(db, { proveedor: 'simulado', cuerpo: JSON.stringify(aviso), encabezados: new Headers() }, NOW)).toEqual({ status: 500 });
    expect(await db.select({ result: gatewayEvent.result, processedAt: gatewayEvent.processedAt }).from(gatewayEvent)).toEqual([{ result: null, processedAt: null }]);
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: v.totalCents }));
    expect((await runPagosTick(db, min(4))).avisos).toBe(0);
    expect((await runPagosTick(db, min(5))).avisos).toBe(1);
    expect(await db.select({ result: gatewayEvent.result }).from(gatewayEvent)).toEqual([{ result: 'aplicado' }]);
    expect(await db.select({ status: sale.status }).from(sale)).toEqual([{ status: 'pagada' }]);
  });

  it('tope por vuelta: 20 nuevos y 5 en error, para que los errores no tapen a los nuevos', async () => {
    for (let i = 0; i < 25; i++) await otro(i);
    for (let i = 100; i < 107; i++) await otro(i, { result: 'error', attempts: 1, nextTryAt: NOW });
    expect((await runPagosTick(db, min(5))).avisos).toBe(25);
    expect(await sinAplicar()).toHaveLength(7);
    expect((await runPagosTick(db, min(6))).avisos).toBe(7);
    expect(await sinAplicar()).toEqual([]);
  });

  it('la pasarela no contesta: deja la vuelta', async () => {
    for (const ref of ['ch_a', 'ch_b']) {
      const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 60, now: NOW, pendiente: { referencia: ref } });
      const aviso = avisoDe({ eventoId: `ev-${ref}`, tipo: 'cobro.pagado', referencia: ref, pagoId: v.paymentId, montoCents: v.totalCents });
      await avisoGuardadoDePrueba(db, { tipo: 'cobro.pagado', eventoId: aviso.eventoId, raw: JSON.parse(JSON.stringify(aviso)), receivedAt: NOW });
    }
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    expect((await runPagosTick(db, min(5))).avisos).toBe(0);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await sinAplicar()).toHaveLength(2);
  });

  it('uno en error que Gerencia cerró con «Ya lo revisé» ya no se reintenta (spec §18)', async () => {
    const ev = await otro(1, { result: 'error', attempts: 1, nextTryAt: NOW });
    await db.transaction((tx) => aRevisarTx(tx, { kind: 'aviso_error', gatewayEventId: ev }));
    const [cosa] = await db.select().from(moneyReview);
    await yaLoRevise(db, await makeEquipo(db, 'duena'), { id: cosa.id, nota: 'Se resolvió a mano' }, NOW);
    expect((await runPagosTick(db, min(10))).avisos).toBe(0);
    expect(pasarela.traducirAviso).not.toHaveBeenCalled();
    expect(await db.select({ result: gatewayEvent.result }).from(gatewayEvent)).toEqual([{ result: 'error' }]);
  });
});

describe('el paso del reloj de pagos', () => {
  it('solo un proceso toma cada minuto (clave pagos.reloj)', async () => {
    expect(await claimPagosTick(db, NOW)).toBe(true);
    expect(await claimPagosTick(db, new Date(NOW.getTime() + 10_000))).toBe(false);
    expect(await claimPagosTick(db, min(1))).toBe(true);
  });

  it('arranca una sola vez por proceso', () => {
    const own = db;
    try {
      expect(startPagosClock(() => own)).toBe(true);
      expect(startPagosClock(() => own)).toBe(false);
    } finally {
      stopPagosClock();
    }
    expect(startPagosClock(() => own)).toBe(true);
    stopPagosClock();
  });

  it('un paso que falla queda en −1 y los demás siguen', async () => {
    await vence();
    h.conductor = new Error('PAYMENTS_PROVIDER no válido');
    expect(await runPagosTick(db, NOW)).toEqual({ vencer: -1, lugares: 0, sin_referencia: 0, reembolsos: 0, avisos: 0, seguimiento: 0, recibos: 0 });
  });
});

describe('recibos (spec 3b §8; plan de la compra, T7)', () => {
  /** Una compra en línea pagada por el camino real (el aviso `cobro.pagado` confirmado): deja su recibo por mandar. */
  async function pagada(cuando = NOW) {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: cuando });
    expect(await pagarCompraDePrueba(db, c, cuando)).toMatchObject({ result: 'aplicado' });
    return c;
  }

  it('va después de `seguimiento` y manda el correo del recibo, con El boleto, una sola vez', async () => {
    const c = await pagada();
    vi.mocked(sendEmail).mockClear();
    const vuelta = await runPagosTick(db, min(1));
    expect(Object.keys(vuelta)).toEqual(['vencer', 'lugares', 'sin_referencia', 'reembolsos', 'avisos', 'seguimiento', 'recibos']);
    expect(vuelta.recibos).toBe(1);
    const recibos = vi.mocked(sendEmail).mock.calls.map(([m]) => m).filter((m) => m.idempotencyKey?.startsWith('recibo:'));
    expect(recibos).toHaveLength(1);
    expect(recibos[0]).toMatchObject({ to: `${ana}@prueba.mx`, subject: 'Tu recibo de LÜMA: 12 clases' });
    expect(recibos[0].html).toContain('Gracias por tu compra, Ana. Ya tienes tus 12 clases.');
    // La fecha (con la hora del cobro, del mismo día) y la vigencia de la copia del paquete llegan al correo.
    expect(recibos[0].text).toContain('Fecha: 23 nov 2026, 10:00 AM');
    expect(recibos[0].text).toContain('Vigencia: 30 días');
    expect(recibos[0].html).toContain('/correo/logo-carbon.png');
    expect(recibos[0].text).toContain(`/cuenta/pagos/${c.saleId}`);
    expect((await runPagosTick(db, min(2))).recibos).toBe(0);
    expect(vi.mocked(sendEmail).mock.calls.filter(([m]) => m.idempotencyKey?.startsWith('recibo:'))).toHaveLength(1);
  });

  it('lee el pie del estudio una vez por vuelta, aunque mande varios', async () => {
    await pagada();
    await pagada(min(1));
    vi.mocked(loadEmailFooter).mockClear();
    vi.mocked(mandarRecibosPendientes).mockClear();
    expect((await runPagosTick(db, min(2))).recibos).toBe(2);
    expect(loadEmailFooter).toHaveBeenCalledTimes(1);
    expect(mandarRecibosPendientes).toHaveBeenCalledTimes(1);
    expect(mandarRecibosPendientes).toHaveBeenCalledWith(db, min(2), { armar: expect.any(Function) });
  });

  it('si falla, queda en −1, los demás pasos siguen y el recibo sale en la vuelta siguiente', async () => {
    await pagada();
    h.fallaRecibos = new Error('se cayó la base');
    expect(await runPagosTick(db, min(1))).toEqual({ vencer: 0, lugares: 0, sin_referencia: 0, reembolsos: 0, avisos: 0, seguimiento: 0, recibos: -1 });
    expect((await runPagosTick(db, min(2))).recibos).toBe(1);
  });
});
