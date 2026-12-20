import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, moneyReview, payment, paymentAttempt, receipt, refund, sale, saleLine, student, studentPackage } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { porRevisar } from '@/lib/dinero/revisar';
import { MUESTRA_UNA_VEZ, grantPackage } from '@/lib/booking/packages';
import { consultarPago } from '@/lib/compra/consultar';
import { TOPE_RECHAZOS_HORA as TOPE } from '@/lib/compra/estado';
import { NOTAS_AVISO, aplicarAvisoTx } from '@/lib/pagos/aplicar';
import type { AvisoNormalizado, DetallePago, EstadoCobro } from '@/lib/pagos/tipos';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { avisoDe, cobroEs } from './helpers/avisos';
import { createTestDb } from './helpers/db';
import { anularDePrueba, avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, pagoPendienteDePrueba, reembolsoPasarelaDePrueba, ventaAbiertaDePrueba } from './helpers/dinero';
import { intentoDePrueba } from './helpers/dinero-filas';
import { makeEquipo } from './helpers/equipo';
import { nuevoConductorFalso } from './helpers/pagos-falso';

/*
 * Aplicar un aviso de la pasarela (spec del dinero, §7): lo que cambia, lo que no cuadra (y nunca se ignora), el pago de
 * más (B2) y la entrega que nunca deshace el cobro (B5). La confirmación con la pasarela y `gateway_event` son de E3.
 */
const ANTES = at('2026-11-23', '09:50');
const NOW = at('2026-11-23', '10:00');
const LUEGO = at('2026-11-23', '11:00');
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});

const aplicar = (aviso: AvisoNormalizado, confirmado: EstadoCobro | null = null, now = NOW, proveedor: 'simulado' | 'conekta' = 'simulado') =>
  inBookingTx(db, (tx) => aplicarAvisoTx(tx, { proveedor, aviso, confirmado }, now));

type Cobro = { saleId: string; saleLineId: string; paymentId: string; referencia: string | null; totalCents: number };
/** Una venta en línea abierta con su pago pendiente (con referencia, salvo `referencia: null`). */
async function abierta(typeKey = '12', opts: { method?: 'en_linea' | 'spei'; referencia?: string | null } = {}): Promise<Cobro> {
  const referencia = opts.referencia === null ? null : (opts.referencia ?? `ch_${randomUUID().slice(0, 8)}`);
  const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey, minutos: 30, now: ANTES, pendiente: { method: opts.method, referencia: referencia ?? undefined } });
  return { saleId: v.saleId, saleLineId: v.saleLineId, paymentId: v.paymentId!, referencia, totalCents: v.totalCents };
}
/** El aviso de que se pagó ese cobro. */
const pagado = (c: Pick<Cobro, 'paymentId' | 'referencia' | 'totalCents'>, extra: Partial<AvisoNormalizado> = {}) =>
  avisoDe({ tipo: 'cobro.pagado', referencia: c.referencia, pagoId: c.paymentId, montoCents: c.totalCents, ...extra });
/** Lo que dice la pasarela al confirmarlo. */
const confirma = (c: Pick<Cobro, 'referencia' | 'totalCents'>, extra: Partial<EstadoCobro> = {}) =>
  cobroEs({ estado: 'pagado', referencia: c.referencia, montoCents: c.totalCents, detalle: { marca: 'visa', ultimos4: '4242' }, ...extra });
const pagos = () => db.select().from(payment);
const ventas = () => db.select().from(sale);
const paquetes = () => db.select({ studentId: studentPackage.studentId, name: studentPackage.name }).from(studentPackage);
const frases = (action: string) => db.select({ actorId: auditLog.actorId, entity: auditLog.entity, entityId: auditLog.entityId, summary: auditLog.summary }).from(auditLog).where(eq(auditLog.action, action));

describe('lo que no mueve dinero o solo va a «Por revisar»', () => {
  it('otro: sin dinero se ignora; con dinero no cuadra (I8)', async () => {
    expect(await aplicar(avisoDe({ tipo: 'otro', mueveDinero: false }))).toEqual({ result: 'ignorado', note: NOTAS_AVISO.sinDinero });
    expect(await aplicar(avisoDe({ tipo: 'otro' }))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.desconocido });
  });

  it('cobro.en_proceso lo anota en el pago (3b)', async () => {
    const c = await abierta();
    expect(await aplicar(avisoDe({ tipo: 'cobro.en_proceso', referencia: c.referencia, pagoId: c.paymentId }))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pendiente', failureCode: null, gatewayState: 'en_proceso' }]);
  });

  it.each([
    ['reembolso.externo', NOTAS_AVISO.externo],
    ['contracargo', NOTAS_AVISO.contracargo],
  ] as const)('%s nunca cambia nada solo: no cuadra, con su pago si lo encuentra', async (tipo, note) => {
    const c = await abierta();
    await pagoEnLineaPagadoDePrueba(db, { paymentId: c.paymentId, now: NOW });
    expect(await aplicar(avisoDe({ tipo, referencia: `sim-externo-${randomUUID()}`, pagoId: c.paymentId, montoCents: 50000 }))).toEqual({ result: 'no_cuadra', note, paymentId: c.paymentId });
    expect(await aplicar(avisoDe({ tipo, referencia: 'no-es-de-nadie', montoCents: 50000 }))).toEqual({ result: 'no_cuadra', note });
    expect(await db.select().from(refund)).toEqual([]);
    expect(await pagos()).toMatchObject([{ status: 'pagado' }]);
  });
});

describe('cobro.pagado', () => {
  it('pago y venta pagados con la hora del cobro, el paquete entregado, su recibo y su frase', async () => {
    const c = await abierta();
    const cobro = at('2026-11-23', '09:59');
    expect(await aplicar(pagado(c), confirma(c, { cobradoEn: cobro }))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pagado', paidAt: cobro, excess: false, providerRef: c.referencia, detail: { marca: 'visa', ultimos4: '4242' } }]);
    expect(await ventas()).toMatchObject([{ status: 'pagada', paidAt: cobro }]);
    expect(await paquetes()).toEqual([{ studentId: ana, name: '12 clases' }]);
    expect((await db.select().from(saleLine))[0].packageId).not.toBeNull();
    expect(await db.select({ kind: receipt.kind, prefix: receipt.prefix, number: receipt.number, status: receipt.status }).from(receipt)).toEqual([
      { kind: 'pago', prefix: 'L-', number: 1, status: 'vigente' },
    ]);
    expect(await frases('venta.pago_en_linea')).toEqual([{ actorId: null, entity: 'venta', entityId: c.saleId, summary: 'Ana pagó 12 clases en línea · $2,100' }]);
  });

  it('de la tarjeta guarda solo marca, últimos 4, cartera y meses, nunca el número (spec §2, regla 5)', async () => {
    const detalle = (x: Record<string, unknown>) => x as DetallePago; // lo que mande un conductor, aunque el tipo no lo deje
    const deUno = async (id: string) => (await db.select({ detail: payment.detail }).from(payment).where(eq(payment.id, id)))[0].detail;
    // Un campo de más (el número, el código) no se guarda.
    const c = await abierta();
    await aplicar(pagado(c), confirma(c, { detalle: detalle({ marca: 'visa', ultimos4: '4242', cartera: 'apple_pay', meses: 3, numero: '4242424242424242', cvc: '123' }) }));
    expect(await deUno(c.paymentId)).toEqual({ marca: 'visa', ultimos4: '4242', cartera: 'apple_pay', meses: 3 });
    // El número en el lugar de los últimos 4, una cartera o unos meses que no son: tampoco. El del aviso pasa por lo mismo.
    const d = await abierta('3');
    await aplicar(pagado(d, { detalle: detalle({ marca: 'mastercard', ultimos4: '5555555555554444', cartera: 'paypal', meses: 'tres' }) }), confirma(d, { detalle: null }));
    expect(await deUno(d.paymentId)).toEqual({ marca: 'mastercard' });
    // Sin nada que se pueda guardar: vacío.
    const e = await abierta('muestra');
    await aplicar(pagado(e), confirma(e, { detalle: detalle({ numero: '4242424242424242' }) }));
    expect(await deUno(e.paymentId)).toBeNull();
  });

  it('sin la hora de la pasarela, la del aviso; sin ninguna, la de ahora (3b §6.2)', async () => {
    const c = await abierta();
    await aplicar(pagado(c, { cobradoEn: at('2026-11-23', '09:57') }), confirma(c));
    const d = await abierta('3');
    await aplicar(pagado(d), confirma(d));
    const [p, q] = await Promise.all([c, d].map(async (x) => (await db.select().from(payment).where(eq(payment.id, x.paymentId)))[0]));
    expect(p.paidAt).toEqual(at('2026-11-23', '09:57'));
    expect(q.paidAt).toEqual(NOW);
  });

  it('encontrado por nuestro id, sin referencia: la anota en la misma transacción', async () => {
    const c = await abierta('12', { referencia: null });
    expect(await aplicar(pagado({ ...c, referencia: 'ch_tarde' }), confirma({ ...c, referencia: 'ch_tarde' }))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pagado', providerRef: 'ch_tarde' }]);
  });

  it('dos veces: la segunda se ignora y no entrega otra vez', async () => {
    const c = await abierta();
    await aplicar(pagado(c), confirma(c));
    expect(await aplicar(pagado(c), confirma(c), LUEGO)).toEqual({ result: 'ignorado', note: NOTAS_AVISO.yaPagado, paymentId: c.paymentId });
    expect(await paquetes()).toHaveLength(1);
    expect(await db.select().from(receipt)).toHaveLength(1);
  });

  it('otro cobro sobre el mismo pago ya pagado: no cuadra, no se ignora (spec §7; revisión del dinero, 1)', async () => {
    const c = await abierta();
    await aplicar(pagado(c), confirma(c));
    // Lo encuentra por nuestro id (`ch_otro_cobro` no es de nadie): es otro cobro con el mismo pago, dinero de más.
    const otro = { ...c, referencia: 'ch_otro_cobro' };
    expect(await aplicar(pagado(otro), confirma(otro), LUEGO)).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.otraReferencia, paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pagado', providerRef: c.referencia, excess: false, paidAt: NOW }]);
    expect(await paquetes()).toHaveLength(1);
    expect(await db.select().from(receipt)).toHaveLength(1);
  });

  it('no encuentra el pago: no cuadra y nada cambia', async () => {
    const c = await abierta();
    // La pasarela confirma sin referencia: así se busca solo por lo que trae el aviso.
    const sinRef = confirma({ ...c, referencia: null });
    for (const aviso of [
      pagado({ ...c, referencia: 'ch_de_nadie' }, { pagoId: null }),
      pagado({ ...c, referencia: null }, { pagoId: 'no-es-uuid' }),
      pagado({ ...c, referencia: null }, { pagoId: randomUUID() }),
    ]) {
      expect(await aplicar(aviso, sinRef)).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.sinPago });
    }
    // De otra pasarela: el mismo pago no es suyo.
    expect(await aplicar(pagado(c), confirma(c), NOW, 'conekta')).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.sinPago });
    expect(await pagos()).toMatchObject([{ status: 'pendiente' }]);
    expect(await paquetes()).toEqual([]);
  });

  it('la referencia de un pago y el id de otro: no cuadra', async () => {
    const c = await abierta();
    const d = await abierta('3');
    expect(await aplicar(pagado(c, { pagoId: d.paymentId }), confirma(c))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.sinPago });
  });

  it.each([
    ['el monto del aviso', { aviso: { montoCents: 100 } }, NOTAS_AVISO.monto],
    ['el monto que confirma la pasarela', { confirmado: { montoCents: 99900 } }, NOTAS_AVISO.monto],
    ['la moneda del aviso', { aviso: { moneda: 'USD' } }, NOTAS_AVISO.moneda],
    ['la moneda que confirma la pasarela', { confirmado: { moneda: 'USD' } }, NOTAS_AVISO.moneda],
    ['la pasarela dice que sigue pendiente', { confirmado: { estado: 'pendiente' } }, NOTAS_AVISO.noConfirma],
    ['la pasarela no lo conoce', { confirmado: { estado: 'no_existe' } }, NOTAS_AVISO.noConfirma],
    ['la pasarela confirma otra referencia', { confirmado: { referencia: 'ch_otra' } }, NOTAS_AVISO.otraReferencia],
  ] as const)('no cuadra %s: nada cambia', async (_, cambio, note) => {
    const c = await abierta();
    const r = await aplicar(pagado(c, 'aviso' in cambio ? cambio.aviso : {}), confirma(c, 'confirmado' in cambio ? cambio.confirmado : {}));
    expect(r).toEqual({ result: 'no_cuadra', note, paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pendiente', paidAt: null }]);
    expect(await ventas()).toMatchObject([{ status: 'abierta' }]);
    expect(await paquetes()).toEqual([]);
  });

  it('sin referencia en ningún lado: no cuadra (el CHECK la exige al quedar pagado)', async () => {
    const c = await abierta('12', { referencia: null });
    expect(await aplicar(pagado(c), confirma(c))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.sinReferencia, paymentId: c.paymentId });
  });

  it('un pago que no cubre la venta: no cuadra', async () => {
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: ANTES });
    const id = await pagoPendienteDePrueba(db, { saleId: v.saleId, amountCents: 100000, referencia: 'ch_poco', now: ANTES });
    const c = { paymentId: id, referencia: 'ch_poco', totalCents: 100000 };
    expect(await aplicar(pagado(c), confirma(c))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.noCubre, paymentId: id });
  });

  it('sin confirmar con la pasarela es un error del programa (I9: E3 siempre confirma)', async () => {
    const c = await abierta();
    await expect(aplicar(pagado(c), null)).rejects.toThrow('sin confirmar con la pasarela');
  });
});

describe('cobro.pagado: tarde, con reintento y de más', () => {
  /** Lo que deja un reintento (como `nuevoPagoPendienteTx` de E4): el primer pago vencido y uno nuevo pendiente. */
  async function conReintento(c: Cobro) {
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, c.paymentId));
    const nuevo = await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, referencia: 'ch_nuevo', now: NOW });
    return { ...c, paymentId: nuevo, referencia: 'ch_nuevo' };
  }

  it.each(['vencida', 'cancelada'] as const)('pago tardío a una venta %s: se paga y se entrega', async (estado) => {
    const c = await abierta();
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, c.paymentId));
    await db.update(sale).set({ status: estado, closedAt: NOW }).where(eq(sale.id, c.saleId));
    expect(await aplicar(pagado(c), confirma(c), LUEGO)).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await ventas()).toMatchObject([{ status: 'pagada', paidAt: LUEGO }]);
    expect(await paquetes()).toHaveLength(1);
  });

  it('paga el primer intento: el reintento pendiente se vence marcado en la misma transacción y su cobro queda por cancelar (K2)', async () => {
    const c = await abierta();
    const r = await conReintento(c);
    expect(await aplicar(pagado(c), confirma(c), LUEGO)).toEqual({ result: 'aplicado', paymentId: c.paymentId, porCancelar: [{ id: r.paymentId, antes: null }] });
    // Su cobro pudo enseñarse y seguir vivo allá: marcado hasta que la pasarela confirme la cancelación (`marcaAlVencer`).
    expect((await db.select().from(payment).where(eq(payment.id, r.paymentId)))[0]).toMatchObject({ status: 'vencido', closedAt: LUEGO, gatewayState: 'sin_respuesta' });
    expect(await paquetes()).toHaveLength(1);
  });

  it('paga el primer intento con un reintento sin referencia todavía: vence sin marca (nadie pudo pagar ese cobro) (K2)', async () => {
    const c = await abierta();
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, c.paymentId));
    const nuevo = await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, now: NOW });
    expect(await aplicar(pagado(c), confirma(c), LUEGO)).toEqual({ result: 'aplicado', paymentId: c.paymentId, porCancelar: [{ id: nuevo, antes: null }] });
    expect((await db.select().from(payment).where(eq(payment.id, nuevo)))[0]).toMatchObject({ status: 'vencido', gatewayState: null });
  });

  it('paga el primer intento con el reintento ya en proceso: vence y se queda en_proceso (K2)', async () => {
    const c = await abierta();
    const r = await conReintento(c);
    await db.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, r.paymentId));
    expect(await aplicar(pagado(c), confirma(c), LUEGO)).toEqual({ result: 'aplicado', paymentId: c.paymentId, porCancelar: [{ id: r.paymentId, antes: 'en_proceso' }] });
    expect((await db.select().from(payment).where(eq(payment.id, r.paymentId)))[0]).toMatchObject({ status: 'vencido', gatewayState: 'en_proceso' });
  });

  it('pago de más: el primer intento llega después de que el reintento ya pagó (B2)', async () => {
    const c = await abierta();
    const r = await conReintento(c);
    await aplicar(pagado(r), confirma(r));
    expect(await aplicar(pagado(c), confirma(c), LUEGO)).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect((await db.select().from(payment).where(eq(payment.id, c.paymentId)))[0]).toMatchObject({ status: 'pagado', excess: true, paidAt: LUEGO });
    expect(await ventas()).toMatchObject([{ status: 'pagada', paidAt: NOW }]);
    expect(await paquetes()).toHaveLength(1);
    expect(await db.select().from(receipt)).toHaveLength(1);
    expect(await db.select({ kind: moneyReview.kind, causeId: moneyReview.causeId, saleId: moneyReview.saleId }).from(moneyReview)).toEqual([
      { kind: 'pago_de_mas', causeId: c.paymentId, saleId: c.saleId },
    ]);
    expect(await frases('venta.pago_de_mas')).toEqual([{ actorId: null, entity: 'venta', entityId: c.saleId, summary: 'Llegó un pago de más de $2,100 de Ana' }]);
  });

  it('Gerencia ya cerró con «Ya lo revisé» un aviso en error de este pago: no cuadra y no entrega (spec §7, paso 5)', async () => {
    const c = await abierta();
    // Lo que deja «Ya lo revisé» (E1b) sobre el aviso en `error` de este pago, al que E3 le anotó el pago al fallar.
    await avisoGuardadoDePrueba(db, { tipo: 'cobro.pagado', result: 'error', attempts: 1, paymentId: c.paymentId, receivedAt: ANTES, processedAt: NOW });
    expect(await aplicar(pagado(c), confirma(c), LUEGO)).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.resueltoAMano, paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pendiente', paidAt: null }]);
    expect(await ventas()).toMatchObject([{ status: 'abierta' }]);
    expect(await paquetes()).toEqual([]);
  });

  it.each(['cobro.rechazado', 'cobro.vencido'] as const)('un aviso %s en error, ya cerrado, no frena el pago legítimo (solo cuentan los que meten dinero)', async (tipo) => {
    const c = await abierta();
    await avisoGuardadoDePrueba(db, { tipo, result: 'error', attempts: 1, paymentId: c.paymentId, receivedAt: ANTES, processedAt: NOW });
    expect(await aplicar(pagado(c), confirma(c), LUEGO)).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pagado' }]);
    expect(await paquetes()).toHaveLength(1);
  });

  it('pago de más a una venta anulada: entra completo y va a «Por revisar» (B2)', async () => {
    const c = await abierta();
    const r = await conReintento(c);
    await aplicar(pagado(r), confirma(r));
    await db.update(sale).set({ status: 'anulada', voidedAt: NOW, voidedBy: 'gerencia', voidKind: 'anulada', voidNote: 'Prueba' }).where(eq(sale.id, c.saleId));
    expect(await aplicar(pagado(c), confirma(c), LUEGO)).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await ventas()).toMatchObject([{ status: 'anulada' }]);
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'pago_de_mas' }]);
  });

  it('la muestra ya tomada: se cobra igual, sin entregar, y la frase lo dice (B5)', async () => {
    const c = await abierta('muestra');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, ANTES);
    expect(await aplicar(pagado(c), confirma(c))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await ventas()).toMatchObject([{ status: 'pagada' }]);
    expect((await db.select().from(saleLine))[0]).toMatchObject({ packageId: null, deliveryIssue: MUESTRA_UNA_VEZ });
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'sin_entregar' }]);
    expect((await frases('venta.pago_en_linea'))[0].summary).toBe('Ana pagó Clase muestra en línea · $150 · sin entregar: queda por revisar');
  });

  it('con la cuenta desactivada, el paquete es suyo igual', async () => {
    const c = await abierta();
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    expect(await aplicar(pagado(c), confirma(c))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await paquetes()).toEqual([{ studentId: ana, name: '12 clases' }]);
  });
});

describe('spei.recibido', () => {
  it('a su pago SPEI: se aplica como un pago, «por SPEI»', async () => {
    const c = await abierta('12', { method: 'spei' });
    expect(await aplicar(avisoDe({ tipo: 'spei.recibido', referencia: c.referencia, pagoId: c.paymentId, montoCents: c.totalCents }), confirma(c, { detalle: null }))).toEqual({
      result: 'aplicado',
      paymentId: c.paymentId,
    });
    expect(await pagos()).toMatchObject([{ status: 'pagado', method: 'spei', detail: null }]);
    expect((await frases('venta.pago_en_linea'))[0].summary).toBe('Ana pagó 12 clases por SPEI · $2,100');
  });

  it('sin pago, o a un pago que no es SPEI: no cuadra y nada cambia', async () => {
    expect(await aplicar(avisoDe({ tipo: 'spei.recibido', referencia: 'clabe-que-nadie-tiene', montoCents: 50000 }), cobroEs({ estado: 'no_existe' }))).toEqual({
      result: 'no_cuadra',
      note: NOTAS_AVISO.speiSinPago,
    });
    const c = await abierta();
    expect(await aplicar(avisoDe({ tipo: 'spei.recibido', referencia: c.referencia, pagoId: c.paymentId, montoCents: c.totalCents }), confirma(c))).toEqual({
      result: 'no_cuadra',
      note: NOTAS_AVISO.speiSinPago,
      paymentId: c.paymentId,
    });
    expect(await pagos()).toMatchObject([{ status: 'pendiente' }]);
  });
});

describe('cobro.rechazado, cobro.fallido y cobro.vencido', () => {
  const sinPagar = (c: Cobro, tipo: 'cobro.rechazado' | 'cobro.fallido' | 'cobro.vencido', extra: Partial<AvisoNormalizado> = {}) =>
    avisoDe({ tipo, referencia: c.referencia, pagoId: c.paymentId, ...extra });

  it('rechazado: el pago sigue pendiente para otro intento y guarda el motivo (S4)', async () => {
    const c = await abierta();
    expect(await aplicar(sinPagar(c, 'cobro.rechazado', { codigoFallo: 'fondos' }))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pendiente', failureCode: 'fondos', closedAt: null }]);
    expect(await ventas()).toMatchObject([{ status: 'abierta' }]);
  });

  it('rechazado sin motivo y sin referencia nueva: la primera vez anota `rechazado` y deja su intento con «tecnico» (3b)', async () => {
    const c = await abierta();
    const xmin = async () => (await db.execute(sql`select xmin::text as x from payment where id = ${c.paymentId}`)).rows[0];
    const antes = await xmin();
    expect(await aplicar(sinPagar(c, 'cobro.rechazado'))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await xmin()).not.toEqual(antes);
    expect(await pagos()).toMatchObject([{ status: 'pendiente', failureCode: null, gatewayState: 'rechazado' }]);
    expect(await db.select({ failureCode: paymentAttempt.failureCode }).from(paymentAttempt)).toEqual([{ failureCode: 'tecnico' }]);
  });

  it('un segundo rechazo igual ya no escribe el pago, y sí deja su intento', async () => {
    const c = await abierta();
    await aplicar(sinPagar(c, 'cobro.rechazado'));
    const xmin = async () => (await db.execute(sql`select xmin::text as x from payment where id = ${c.paymentId}`)).rows[0];
    const antes = await xmin();
    expect(await aplicar(sinPagar(c, 'cobro.rechazado'))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await xmin()).toEqual(antes);
    expect(await pagos()).toMatchObject([{ status: 'pendiente', failureCode: null, gatewayState: 'rechazado' }]);
    expect(await db.select({ failureCode: paymentAttempt.failureCode }).from(paymentAttempt)).toEqual([{ failureCode: 'tecnico' }, { failureCode: 'tecnico' }]);
  });

  it('fallido: el pago queda fallido con su motivo y la venta sigue abierta', async () => {
    const c = await abierta();
    expect(await aplicar(sinPagar(c, 'cobro.fallido', { codigoFallo: 'banco' }))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'fallido', failureCode: 'banco', closedAt: NOW }]);
    expect(await ventas()).toMatchObject([{ status: 'abierta' }]);
  });

  it('vencido: el pago queda vencido', async () => {
    const c = await abierta();
    expect(await aplicar(sinPagar(c, 'cobro.vencido'))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'vencido', closedAt: NOW }]);
  });

  it('un pago que todavía no tenía referencia la recibe (S3)', async () => {
    const c = await abierta('12', { referencia: null });
    await aplicar(sinPagar({ ...c, referencia: 'ch_x' }, 'cobro.fallido'));
    expect(await pagos()).toMatchObject([{ status: 'fallido', providerRef: 'ch_x' }]);
  });

  it.each(['cobro.rechazado', 'cobro.fallido', 'cobro.vencido'] as const)('%s sobre un pago ya pagado se ignora: no retrocede (carrera 4)', async (tipo) => {
    const c = await abierta();
    await aplicar(pagado(c), confirma(c));
    expect(await aplicar(sinPagar(c, tipo, { codigoFallo: 'tecnico' }), null, LUEGO)).toEqual({ result: 'ignorado', note: NOTAS_AVISO.noPendiente, paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pagado', failureCode: null }]);
    expect(await db.select().from(paymentAttempt)).toEqual([]);
  });

  it('no encuentra el pago u otra referencia: no cuadra', async () => {
    expect(await aplicar(avisoDe({ tipo: 'cobro.fallido', referencia: 'ch_de_nadie' }))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.sinPago });
    const c = await abierta();
    expect(await aplicar(sinPagar({ ...c, referencia: 'ch_otra' }, 'cobro.vencido'))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.otraReferencia, paymentId: c.paymentId });
    expect(await pagos()).toMatchObject([{ status: 'pendiente' }]);
  });
});

describe('reembolso.hecho, reembolso.fallido y reembolso.revertido', () => {
  /** Una venta pagada en línea (recibo L-0001) con un reembolso de $500 a la pasarela, pendiente. */
  async function conReembolso(referencia?: string) {
    const c = await abierta();
    await aplicar(pagado(c), confirma(c), ANTES);
    const refundId = await reembolsoPasarelaDePrueba(db, { saleId: c.saleId, paymentId: c.paymentId, montoCents: 50000, referencia, now: ANTES });
    return { ...c, refundId };
  }
  const deReembolso = (r: { refundId: string }, tipo: 'reembolso.hecho' | 'reembolso.fallido' | 'reembolso.revertido', extra: Partial<AvisoNormalizado> = {}) =>
    avisoDe({ tipo, reembolsoId: r.refundId, montoCents: 50000, ...extra });
  const reembolsos = () => db.select().from(refund);
  const devoluciones = () => db.select({ prefix: receipt.prefix, number: receipt.number, status: receipt.status }).from(receipt).where(eq(receipt.kind, 'devolucion'));

  it('hecho: con su referencia, su comprobante D- y su frase; dos veces se ignora', async () => {
    const r = await conReembolso();
    expect(await aplicar(deReembolso(r, 'reembolso.hecho', { referencia: 'rf_1' }))).toEqual({ result: 'aplicado', refundId: r.refundId });
    expect(await reembolsos()).toMatchObject([{ status: 'hecho', doneAt: NOW, providerRef: 'rf_1' }]);
    expect(await devoluciones()).toEqual([{ prefix: 'D-', number: 1, status: 'vigente' }]);
    expect(await frases('venta.reembolso_hecho')).toEqual([{ actorId: null, entity: 'venta', entityId: r.saleId, summary: 'La pasarela devolvió $500 a Ana (D-0001)' }]);
    expect(await aplicar(deReembolso(r, 'reembolso.hecho', { referencia: 'rf_1' }), null, LUEGO)).toEqual({ result: 'ignorado', note: NOTAS_AVISO.yaAplicado, refundId: r.refundId });
    expect(await devoluciones()).toHaveLength(1);
  });

  it('fallido: con su código, a «Por revisar» y su frase; dos veces se ignora', async () => {
    const r = await conReembolso('rf_1');
    expect(await aplicar(deReembolso(r, 'reembolso.fallido', { referencia: 'rf_1', codigoFallo: 'tecnico' }))).toEqual({ result: 'aplicado', refundId: r.refundId });
    expect(await reembolsos()).toMatchObject([{ status: 'fallido', failureCode: 'tecnico' }]);
    expect(await db.select({ kind: moneyReview.kind, causeId: moneyReview.causeId }).from(moneyReview)).toEqual([{ kind: 'reembolso_fallido', causeId: r.refundId }]);
    expect((await frases('venta.reembolso_fallido'))[0].summary).toBe('La pasarela no pudo devolver $500 a Ana');
    expect(await aplicar(deReembolso(r, 'reembolso.fallido'), null, LUEGO)).toEqual({ result: 'ignorado', note: NOTAS_AVISO.yaAplicado, refundId: r.refundId });
  });

  it.each(['reembolso.revertido', 'reembolso.fallido'] as const)('%s sobre uno ya hecho: el dinero volvió, su D- se cancela y va a «Por revisar»', async (tipo) => {
    const r = await conReembolso();
    await aplicar(deReembolso(r, 'reembolso.hecho', { referencia: 'rf_1' }));
    expect(await aplicar(deReembolso(r, tipo, { referencia: 'rf_1' }), null, LUEGO)).toEqual({ result: 'aplicado', refundId: r.refundId });
    expect(await reembolsos()).toMatchObject([{ status: 'fallido' }]);
    expect(await devoluciones()).toEqual([{ prefix: 'D-', number: 1, status: 'cancelado' }]);
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'reembolso_fallido' }]);
    expect((await frases('venta.reembolso_fallido'))[0].summary).toBe('La devolución de $500 a Ana (D-0001) se revirtió: el dinero volvió al estudio');
  });

  it('fallido sin referencia sobre uno hecho: cuenta como revertido (la spec §7 no pide la referencia)', async () => {
    const r = await conReembolso();
    await aplicar(deReembolso(r, 'reembolso.hecho', { referencia: 'rf_1' }));
    expect(await aplicar(deReembolso(r, 'reembolso.fallido', { referencia: null }), null, LUEGO)).toEqual({ result: 'aplicado', refundId: r.refundId });
    expect(await reembolsos()).toMatchObject([{ status: 'fallido', providerRef: 'rf_1' }]);
    expect(await devoluciones()).toEqual([{ prefix: 'D-', number: 1, status: 'cancelado' }]);
    expect(await db.select({ kind: moneyReview.kind, causeId: moneyReview.causeId }).from(moneyReview)).toEqual([{ kind: 'reembolso_fallido', causeId: r.refundId }]);
  });

  it.each(['reembolso.fallido', 'reembolso.revertido'] as const)('%s con otra referencia sobre uno hecho: no cuadra y su D- sigue (revisión del dinero, 2)', async (tipo) => {
    const r = await conReembolso();
    await aplicar(deReembolso(r, 'reembolso.hecho', { referencia: 'rf_1' }));
    expect(await aplicar(deReembolso(r, tipo, { referencia: 'rf_viejo' }), null, LUEGO)).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.otraReferencia, refundId: r.refundId });
    expect(await reembolsos()).toMatchObject([{ status: 'hecho', providerRef: 'rf_1' }]);
    expect(await devoluciones()).toEqual([{ prefix: 'D-', number: 1, status: 'vigente' }]);
    expect(await db.select().from(moneyReview)).toEqual([]);
  });

  it('fallido con otra referencia sobre uno pendiente: no cuadra y sigue pendiente', async () => {
    const r = await conReembolso('rf_1');
    expect(await aplicar(deReembolso(r, 'reembolso.fallido', { referencia: 'rf_viejo' }))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.otraReferencia, refundId: r.refundId });
    expect(await reembolsos()).toMatchObject([{ status: 'pendiente' }]);
  });

  it('lo que no espera: hecho sobre uno fallido, revertido sobre uno pendiente', async () => {
    const r = await conReembolso();
    expect(await aplicar(deReembolso(r, 'reembolso.revertido'))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.noEspera, refundId: r.refundId });
    await aplicar(deReembolso(r, 'reembolso.fallido'));
    expect(await aplicar(deReembolso(r, 'reembolso.hecho', { referencia: 'rf_1' }), null, LUEGO)).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.noEspera, refundId: r.refundId });
    expect(await reembolsos()).toMatchObject([{ status: 'fallido' }]);
  });

  describe('en una venta anulada (spec §5.2, último párrafo; §18, B3)', () => {
    /**
     * Una venta pagada en línea y anulada con todo su dinero de vuelta a la tarjeta, como lo deja Anular: el reembolso de
     * $2,100 `pendiente` en la misma transacción, y la venta con disponible cero.
     */
    async function anuladaConReembolso() {
      const c = await abierta();
      await aplicar(pagado(c), confirma(c), ANTES);
      const refundId = (await anularDePrueba(db, { saleId: c.saleId, reembolso: { paymentId: c.paymentId, montoCents: c.totalCents, referencia: 'rf_1' }, now: ANTES }))!;
      expect((await dineroDeVenta(db, c.saleId)).disponibleCents).toBe(0);
      return { ...c, refundId };
    }
    const todo = (r: { refundId: string; totalCents: number }, tipo: 'reembolso.hecho' | 'reembolso.fallido' | 'reembolso.revertido') =>
      deReembolso(r, tipo, { referencia: 'rf_1', montoCents: r.totalCents, codigoFallo: tipo === 'reembolso.hecho' ? null : 'tecnico' });
    /** La base no lo rechaza: el reembolso queda `fallido`, el disponible sube de 0 a $2,100 y sale en «Por revisar», todo por devolver. */
    async function quedaPorDevolver(r: { saleId: string; refundId: string }) {
      expect(await reembolsos()).toMatchObject([{ status: 'fallido' }]);
      expect(await ventas()).toMatchObject([{ status: 'anulada' }]);
      expect((await dineroDeVenta(db, r.saleId)).disponibleCents).toBe(210000);
      const [cosa, ...otras] = await porRevisar(db, await makeEquipo(db, 'duena'));
      expect(otras).toEqual([]);
      expect(cosa).toMatchObject({
        kind: 'reembolso_fallido',
        venta: { id: r.saleId, status: 'anulada', disponibleCents: 210000, porDevolverCents: 210000, reembolsoPendiente: false },
        reembolso: { id: r.refundId, status: 'fallido', montoCents: 210000 },
      });
    }

    it('pendiente que la pasarela no pudo hacer: queda fallido y todo está por devolver', async () => {
      const r = await anuladaConReembolso();
      expect(await aplicar(todo(r, 'reembolso.fallido'), null, LUEGO)).toEqual({ result: 'aplicado', refundId: r.refundId });
      await quedaPorDevolver(r);
    });

    it.each(['reembolso.revertido', 'reembolso.fallido'] as const)('hecho y luego %s: su D- se cancela y todo está por devolver', async (tipo) => {
      const r = await anuladaConReembolso();
      expect(await aplicar(todo(r, 'reembolso.hecho'))).toEqual({ result: 'aplicado', refundId: r.refundId });
      expect(await devoluciones()).toEqual([{ prefix: 'D-', number: 1, status: 'vigente' }]);
      expect((await dineroDeVenta(db, r.saleId)).disponibleCents).toBe(0);
      expect(await aplicar(todo(r, tipo), null, LUEGO)).toEqual({ result: 'aplicado', refundId: r.refundId });
      expect(await devoluciones()).toEqual([{ prefix: 'D-', number: 1, status: 'cancelado' }]);
      await quedaPorDevolver(r);
    });
  });

  it('no lo encuentra, otro monto u otra referencia: no cuadra', async () => {
    const r = await conReembolso('rf_1');
    expect(await aplicar(avisoDe({ tipo: 'reembolso.hecho', referencia: 'rf_de_nadie' }))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.sinReembolso });
    expect(await aplicar(deReembolso(r, 'reembolso.hecho', { montoCents: 100 }))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.monto, refundId: r.refundId });
    // `rf_2` no es de nadie: lo encuentra por su id, y su referencia ya anotada no es esa.
    expect(await aplicar(deReembolso(r, 'reembolso.hecho', { referencia: 'rf_2' }))).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.otraReferencia, refundId: r.refundId });
    expect(await aplicar(deReembolso(r, 'reembolso.hecho', { referencia: null }), null, NOW, 'conekta')).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.sinReembolso });
    expect(await reembolsos()).toMatchObject([{ status: 'pendiente' }]);
  });
});

describe('un rechazo cuenta una vez, lo vea primero la consulta o el aviso (caso 43, spec 3b §11.7; F1, Fable 1 y spec 1)', () => {
  /** Los rechazos que cuentan para el tope de Ana. */
  const cuantos = async () => (await db.select({ id: paymentAttempt.id }).from(paymentAttempt).where(eq(paymentAttempt.studentId, ana))).length;
  const rechazo = (c: Pick<Cobro, 'paymentId' | 'referencia'>, intento: string | null) =>
    avisoDe({ tipo: 'cobro.rechazado', referencia: c.referencia, pagoId: c.paymentId, codigoFallo: 'fondos', ...(intento ? { intento } : {}) });
  /** Lo que la consulta de la pasarela ve de ese pago: el intento rechazado con el cobro vivo (o lo que se le dé). */
  async function consulta(c: Pick<Cobro, 'paymentId' | 'referencia'>, intento: string | null, extra: Partial<EstadoCobro> = {}, now = NOW) {
    const conductor = nuevoConductorFalso();
    conductor.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: c.referencia, codigoFallo: 'fondos', ...(intento ? { intento } : {}), ...extra }));
    const r = await consultarPago(db, c.paymentId, now, { conductor });
    return { r, conductor };
  }
  /** «Intentar otra vez» sin la pasarela: el pago anterior vence y nace otro pendiente en la misma venta. */
  async function otroPago(c: Cobro, n: number): Promise<Cobro> {
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, c.paymentId));
    const referencia = `ch_${n}_${randomUUID().slice(0, 6)}`;
    const paymentId = await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, referencia, now: NOW });
    return { ...c, paymentId, referencia };
  }
  const estadoDe = async (id: string) => (await db.select({ status: payment.status }).from(payment).where(eq(payment.id, id)))[0]?.status;

  it('la consulta lo ve, «Intentar otra vez» vence el pago y luego llega su aviso: cuenta 1', async () => {
    const c = await abierta();
    expect((await consulta(c, 'cargo_1')).r).toEqual({ tipo: 'no_pagado', rechazo: 'fondos', vivo: true });
    expect(await cuantos()).toBe(1);
    await otroPago(c, 2);
    expect(await aplicar(rechazo(c, 'cargo_1'))).toEqual({ result: 'ignorado', note: NOTAS_AVISO.noPendiente, paymentId: c.paymentId });
    expect(await cuantos()).toBe(1);
  });

  it('el aviso llega primero y luego la consulta lo ve: cuenta 1', async () => {
    const c = await abierta();
    expect(await aplicar(rechazo(c, 'cargo_1'))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    await consulta(c, 'cargo_1');
    expect(await cuantos()).toBe(1);
    expect(await pagos()).toMatchObject([{ status: 'pendiente', failureCode: 'fondos', gatewayState: 'rechazado' }]);
  });

  it('dos intentos distintos del mismo pago (reintento en el mismo cobro) cuentan 2', async () => {
    const c = await abierta();
    await aplicar(rechazo(c, 'cargo_1'));
    await consulta(c, 'cargo_2');
    await aplicar(rechazo(c, 'cargo_2'));
    expect(await cuantos()).toBe(2);
  });

  it('la consulta repetida del mismo rechazo cuenta 1, también sin intento', async () => {
    const c = await abierta();
    await consulta(c, null);
    await consulta(c, null);
    expect(await cuantos()).toBe(1);
  });

  it.each([
    ['charge.declined y luego order.declined', ['cobro.rechazado', 'cobro.fallido']],
    ['order.declined y luego charge.declined', ['cobro.fallido', 'cobro.rechazado']],
  ] as const)('duda 6: %s del mismo cargo cuentan 1', async (_, tipos) => {
    const c = await abierta();
    for (const tipo of tipos) await aplicar(avisoDe({ tipo, referencia: c.referencia, pagoId: c.paymentId, codigoFallo: 'fondos', intento: 'cargo_1' }));
    expect(await cuantos()).toBe(1);
    expect(await pagos()).toMatchObject([{ status: 'fallido' }]);
  });

  it(`spec 1: con ${TOPE - 1} rechazos antes, el quinto por aviso vence el pago y lo da para cancelar; con ${TOPE - 1} en total, sigue pendiente`, async () => {
    const c = await abierta();
    for (let i = 0; i < TOPE - 2; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    expect(await aplicar(rechazo(c, 'cargo_4'))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await cuantos()).toBe(TOPE - 1);
    expect(await estadoDe(c.paymentId)).toBe('pendiente');
    expect(await aplicar(rechazo(c, 'cargo_5'))).toEqual({ result: 'aplicado', paymentId: c.paymentId, porCancelar: [{ id: c.paymentId, antes: 'rechazado' }] });
    expect(await pagos()).toMatchObject([{ status: 'vencido', failureCode: 'fondos', gatewayState: 'sin_respuesta', closedAt: NOW }]);
  });

  it('caso mixto: rechazos vistos por la consulta y por el aviso, cada uno repetido por el otro lado, llegan al quinto por aviso', async () => {
    let c = await abierta();
    await consulta(c, 'a1'); // 1: la consulta primero…
    const segundo = await otroPago(c, 2);
    await aplicar(rechazo(c, 'a1')); // …y su aviso tarde, ya vencido
    c = segundo;
    await aplicar(rechazo(c, 'a2')); // 2: el aviso primero…
    await consulta(c, 'a2'); // …y la consulta después
    c = await otroPago(c, 3);
    await consulta(c, 'a3'); // 3
    c = await otroPago(c, 4);
    await aplicar(rechazo(c, 'a4')); // 4
    expect(await cuantos()).toBe(4);
    c = await otroPago(c, 5);
    expect(await aplicar(rechazo(c, 'a5'))).toEqual({ result: 'aplicado', paymentId: c.paymentId, porCancelar: [{ id: c.paymentId, antes: 'rechazado' }] });
    expect(await estadoDe(c.paymentId)).toBe('vencido');
    expect(await cuantos()).toBe(TOPE);
  });

  it('caso mixto: el quinto lo ve la consulta: vence el pago y cancela su cobro, como el aviso', async () => {
    let c = await abierta();
    for (let i = 1; i < TOPE; i++) {
      if (i % 2) await consulta(c, `b${i}`);
      else await aplicar(rechazo(c, `b${i}`));
      c = await otroPago(c, i + 1);
    }
    expect(await cuantos()).toBe(TOPE - 1);
    const { r, conductor } = await consulta(c, `b${TOPE}`);
    expect(r).toEqual({ tipo: 'no_pagado', rechazo: 'fondos', vivo: false });
    expect(await pagos()).toMatchObject(expect.arrayContaining([expect.objectContaining({ id: c.paymentId, status: 'vencido', failureCode: 'fondos', gatewayState: 'rechazado' })]));
    expect(conductor.cancelarCobro).toHaveBeenCalledWith(c.referencia);
    expect(await cuantos()).toBe(TOPE);
    // Su aviso tardío ya no cuenta otra vez.
    expect(await aplicar(rechazo(c, `b${TOPE}`))).toMatchObject({ result: 'ignorado' });
    expect(await cuantos()).toBe(TOPE);
  });

  it('un rechazo sobre un pago ya pagado no cuenta (carrera 4), aunque traiga su intento', async () => {
    const c = await abierta();
    await aplicar(pagado(c), confirma(c));
    expect(await aplicar(rechazo(c, 'cargo_1'), null, LUEGO)).toMatchObject({ result: 'ignorado' });
    expect(await cuantos()).toBe(0);
  });

  // F1, segunda vuelta: la rama que anota un rechazo nuevo sobre un pago que ya no está pendiente, con pruebas que muerden.
  const fallido = (c: Pick<Cobro, 'paymentId' | 'referencia'>, intento: string | null, extra: Partial<AvisoNormalizado> = {}) =>
    avisoDe({ tipo: 'cobro.fallido', referencia: c.referencia, pagoId: c.paymentId, codigoFallo: 'banco', ...(intento ? { intento } : {}), ...extra });

  it('vencido por «Intentar otra vez» sin consulta y luego su rechazo con un intento nuevo: ignorado y cuenta 1', async () => {
    const c = await abierta();
    await otroPago(c, 2);
    expect(await aplicar(rechazo(c, 'cargo_1'))).toEqual({ result: 'ignorado', note: NOTAS_AVISO.noPendiente, paymentId: c.paymentId });
    expect(await cuantos()).toBe(1);
  });

  it('pago fallido y luego el charge.declined de otro cargo: cuenta 2', async () => {
    const c = await abierta();
    expect(await aplicar(fallido(c, 'cargo_1'))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await estadoDe(c.paymentId)).toBe('fallido');
    expect(await aplicar(rechazo(c, 'cargo_2'))).toEqual({ result: 'ignorado', note: NOTAS_AVISO.noPendiente, paymentId: c.paymentId });
    expect(await cuantos()).toBe(2);
  });

  it('cuenta cero no: el order.declined (con intento) de un pago que ya venció cuenta 1, y su charge.declined después no lo repite', async () => {
    const c = await abierta();
    await otroPago(c, 2);
    expect(await aplicar(fallido(c, 'cargo_1'))).toEqual({ result: 'ignorado', note: NOTAS_AVISO.noPendiente, paymentId: c.paymentId });
    expect(await cuantos()).toBe(1);
    await aplicar(rechazo(c, 'cargo_1'));
    expect(await cuantos()).toBe(1);
  });

  it('sin intento, un cobro.fallido tardío no cuenta: puede ser la cancelación que pedimos nosotros', async () => {
    const c = await abierta();
    await otroPago(c, 2);
    expect(await aplicar(fallido(c, null))).toMatchObject({ result: 'ignorado' });
    expect(await cuantos()).toBe(0);
  });

  it('la consulta ve fallido con intento sobre un pago vencido: cuenta 1; sin intento no cuenta', async () => {
    const c = await abierta();
    await otroPago(c, 2);
    await consulta(c, 'cargo_1', { estado: 'fallido' });
    expect(await cuantos()).toBe(1);
    const d = await abierta('3');
    await otroPago(d, 3);
    await consulta(d, null, { estado: 'fallido' });
    expect(await cuantos()).toBe(1);
  });

  it('una consulta fallido sobre un pendiente deja su renglón (sin intento, uno por pago)', async () => {
    const c = await abierta();
    await consulta(c, null, { estado: 'fallido' });
    await consulta(c, null, { estado: 'fallido' });
    expect(await cuantos()).toBe(1);
    expect(await pagos()).toMatchObject([{ status: 'pendiente', failureCode: 'fondos', gatewayState: 'rechazado' }]);
  });

  it('dos cargos rechazados en la misma orden y la consulta llega después del segundo, sin avisos: cuenta 2; sus avisos tardíos no suman', async () => {
    const c = await abierta();
    const rechazos = [
      { intento: 'cargo_1', codigoFallo: 'banco' as const },
      { intento: 'cargo_2', codigoFallo: 'fondos' as const },
    ];
    await consulta(c, 'cargo_2', { rechazos });
    expect(await cuantos()).toBe(2);
    expect(await db.select({ attemptRef: paymentAttempt.attemptRef, failureCode: paymentAttempt.failureCode }).from(paymentAttempt)).toEqual(
      expect.arrayContaining([
        { attemptRef: 'cargo_1', failureCode: 'banco' },
        { attemptRef: 'cargo_2', failureCode: 'fondos' },
      ]),
    );
    await aplicar(rechazo(c, 'cargo_1'));
    await aplicar(rechazo(c, 'cargo_2'));
    expect(await cuantos()).toBe(2);
  });

  it('la orden muerta con dos cargos rechazados, consultada con el pago ya vencido: cuenta 2', async () => {
    const c = await abierta();
    await otroPago(c, 2);
    await consulta(c, 'cargo_2', { estado: 'fallido', rechazos: [{ intento: 'cargo_1', codigoFallo: 'banco' }, { intento: 'cargo_2', codigoFallo: 'fondos' }] });
    expect(await cuantos()).toBe(2);
  });

  it('sin la lista entera de cargos (no se sabe si hubo otros): la consulta cuenta solo el último, como antes', async () => {
    const c = await abierta();
    await consulta(c, 'cargo_2');
    expect(await cuantos()).toBe(1);
  });

  it('el order.declined con dos cargos rechazados cuenta 2, y los charge.declined de cada uno no suman', async () => {
    const c = await abierta();
    await aplicar(fallido(c, 'cargo_2', { rechazos: [{ intento: 'cargo_1', codigoFallo: 'banco' }, { intento: 'cargo_2', codigoFallo: 'banco' }] }));
    expect(await cuantos()).toBe(2);
    await aplicar(rechazo(c, 'cargo_1'));
    await aplicar(rechazo(c, 'cargo_2'));
    expect(await cuantos()).toBe(2);
  });

  it('el quinto por aviso vence el pago marcado sin_respuesta en la misma transacción (lo quita solo la cancelación confirmada)', async () => {
    const c = await abierta();
    for (let i = 0; i < TOPE - 1; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    expect(await aplicar(rechazo(c, 'cargo_5'))).toEqual({ result: 'aplicado', paymentId: c.paymentId, porCancelar: [{ id: c.paymentId, antes: 'rechazado' }] });
    expect(await pagos()).toMatchObject([{ status: 'vencido', failureCode: 'fondos', gatewayState: 'sin_respuesta' }]);
  });

  // Hallazgo de Fable (F1, menor): el quinto llega sobre un pago que ya no está pendiente (lo venció «Intentar otra vez»)
  // mientras la venta tiene otro pendiente con su pieza abierta. Se cierra a la quinta (spec 3b §11.7, caso 43): ese
  // pendiente vence marcado en la misma transacción y se da para cancelar después (`cancelarVencido`).
  const pagoDe = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];
  it('el quinto por aviso sobre un pago ya vencido vence el pendiente vivo de la venta, marcado, y lo da para cancelar', async () => {
    const c = await abierta();
    for (let i = 0; i < TOPE - 1; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    const d = await otroPago(c, 2);
    await db.update(payment).set({ gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId)); // su cancelación sin confirmar
    expect(await aplicar(rechazo(c, 'cargo_5'))).toEqual({ result: 'ignorado', note: NOTAS_AVISO.noPendiente, paymentId: c.paymentId, porCancelar: [{ id: d.paymentId, antes: null }] });
    expect(await cuantos()).toBe(TOPE);
    expect(await pagoDe(d.paymentId)).toMatchObject({ status: 'vencido', closedAt: NOW, gatewayState: 'sin_respuesta', failureCode: null });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  it('el quinto por consulta sobre un pago ya vencido vence el pendiente vivo de la venta y cancela su cobro después', async () => {
    const c = await abierta();
    for (let i = 0; i < TOPE - 1; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    const d = await otroPago(c, 2);
    await db.update(payment).set({ gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId));
    const { r, conductor } = await consulta(c, 'cargo_5');
    expect(r).toEqual({ tipo: 'no_pagado', rechazo: 'fondos', vivo: true });
    expect(await cuantos()).toBe(TOPE);
    // Confirmada la cancelación, la marca vuelve a lo que tenía antes de vencer (sin nada).
    expect(conductor.cancelarCobro).toHaveBeenCalledWith(d.referencia);
    expect(await pagoDe(d.paymentId)).toMatchObject({ status: 'vencido', closedAt: NOW, gatewayState: null });
    // El vencido se queda con su marca (decisión 16): su cobro sigue vivo allá y lo sigue `seguimiento`.
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  it('el cuarto sobre un pago ya vencido no toca el pendiente vivo de la venta', async () => {
    const c = await abierta();
    for (let i = 0; i < TOPE - 2; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    const d = await otroPago(c, 2);
    expect(await aplicar(rechazo(c, 'cargo_4'))).toEqual({ result: 'ignorado', note: NOTAS_AVISO.noPendiente, paymentId: c.paymentId });
    expect((await consulta(c, 'cargo_4')).conductor.cancelarCobro).not.toHaveBeenCalled(); // el mismo rechazo: sigue en 4
    expect(await cuantos()).toBe(TOPE - 1);
    expect(await pagoDe(d.paymentId)).toMatchObject({ status: 'pendiente' });
  });
});

describe('consultarPago: «aplicado» solo si la consulta pagó el pago (F1, Fable 4)', () => {
  const consultaPagada = async (c: Cobro, extra: Partial<EstadoCobro> = {}) => {
    const conductor = nuevoConductorFalso();
    conductor.consultarCobro.mockResolvedValue(confirma(c, extra));
    return consultarPago(db, c.paymentId, NOW, { conductor });
  };

  it('pagado y aplicado: true', async () => {
    const c = await abierta();
    expect(await consultaPagada(c)).toEqual({ tipo: 'pagado', aplicado: true });
    expect(await pagos()).toMatchObject([{ status: 'pagado' }]);
  });

  it('pagado pero no cuadra (otro monto): false, el pago sigue pendiente y va a «Por revisar»', async () => {
    const c = await abierta();
    expect(await consultaPagada(c, { montoCents: c.totalCents + 100 })).toEqual({ tipo: 'pagado', aplicado: false });
    expect(await pagos()).toMatchObject([{ status: 'pendiente' }]);
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'aviso_no_cuadra' }]);
    // La segunda consulta encuentra la suya ya procesada: sigue sin aplicarse.
    expect(await consultaPagada(c, { montoCents: c.totalCents + 100 })).toEqual({ tipo: 'pagado', aplicado: false });
  });
});
