import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { gatewayEvent, moneyReview, payment, receipt, refund, sale, studentPackage } from '@/db/schema';
import { NOTAS_AVISO } from '@/lib/pagos/aplicar';
import { recibirAviso } from '@/lib/pagos/aviso';
import { pedirCobro } from '@/lib/pagos/cobrar';
import { FIRMA_SIMULADO, accionSimulada, conductorSimulado, firmarSimulado, type AccionSimulado } from '@/lib/pagos/simulado';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { reembolsoPasarelaDePrueba, ventaAbiertaDePrueba } from './helpers/dinero';

/*
 * El camino de verdad con el conductor simulado (spec del dinero, §6 y §18): E4 pide el cobro, C2 manda su aviso firmado
 * y entra por recibirAviso (E3), que lo confirma con la tabla del simulado (I9) y lo aplica (E2).
 */
const LLAVE = 'llave-de-prueba-del-simulado-0123456789';
const NOW = at('2026-11-23', '10:00');
let db: Db;
let ana: string;
beforeEach(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', LLAVE);
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});
afterEach(() => vi.unstubAllEnvs());

/** Lo que hace la ruta del simulado con cada aviso: mandarlo a la ruta del aviso (C2). */
const enviar = async (cuerpo: string, encabezados: Headers) => (await recibirAviso(db, { proveedor: 'simulado', cuerpo, encabezados }, NOW)).status;
const accion = (ref: string, a: AccionSimulado, extra: { montoCents?: number; motivo?: 'fondos' | 'banco' } = {}) => accionSimulada(db, { ref, accion: a, ...extra }, enviar, NOW);

async function cobrando(method: 'en_linea' | 'spei' = 'en_linea') {
  const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { method } });
  await pedirCobro(db, v.paymentId!, NOW, { volverA: `http://reservas.localhost:3000/compra/${v.saleId}` });
  const [p] = await db.select().from(payment).where(eq(payment.id, v.paymentId!));
  return { saleId: v.saleId, paymentId: p.id, ref: p.providerRef! };
}
const pago = async () => (await db.select().from(payment))[0];

describe('el aviso con el simulado', () => {
  it('pagar: aplicado, con su paquete, su recibo y la tarjeta', async () => {
    const c = await cobrando();
    expect(await accion(c.ref, 'pagar')).toEqual({ avisos: [200] });
    expect(await db.select({ status: sale.status }).from(sale)).toEqual([{ status: 'pagada' }]);
    expect(await pago()).toMatchObject({ status: 'pagado', detail: { marca: 'visa', ultimos4: '4242' } });
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect(await db.select().from(receipt)).toHaveLength(1);
  });

  it('el aviso dos veces: se guarda y se entrega una vez', async () => {
    const c = await cobrando();
    expect(await accion(c.ref, 'aviso_doble')).toEqual({ avisos: [200, 200] });
    expect(await db.select().from(gatewayEvent)).toHaveLength(1);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
  });

  it('otro monto: no cuadra, a «Por revisar», nada se entrega', async () => {
    const c = await cobrando();
    expect(await accion(c.ref, 'otro_monto', { montoCents: 100000 })).toEqual({ avisos: [200] });
    expect(await db.select().from(gatewayEvent)).toMatchObject([{ result: 'no_cuadra', note: NOTAS_AVISO.monto }]);
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'aviso_no_cuadra' }]);
    expect(await db.select().from(studentPackage)).toEqual([]);
  });

  it.each([
    ['rechazar_intento', { motivo: 'fondos' }, { status: 'pendiente', failureCode: 'fondos' }],
    ['rechazar', { motivo: 'banco' }, { status: 'fallido', failureCode: 'banco' }],
    ['vencer', {}, { status: 'vencido' }],
    ['en_proceso', {}, { status: 'pendiente', failureCode: null }],
  ] as const)('%s: el pago queda como dice la pasarela y la venta sigue abierta', async (a, extra, esperado) => {
    const c = await cobrando();
    expect(await accion(c.ref, a, extra)).toEqual({ avisos: [200] });
    expect(await pago()).toMatchObject(esperado);
    expect(await db.select({ status: sale.status }).from(sale)).toEqual([{ status: 'abierta' }]);
  });

  it('SPEI recibido: aplicado', async () => {
    const c = await cobrando('spei');
    expect(await accion(c.ref, 'spei_recibido')).toEqual({ avisos: [200] });
    expect(await pago()).toMatchObject({ status: 'pagado', method: 'spei' });
  });

  it('contracargo: no cuadra y a «Por revisar», sin tocar el pago', async () => {
    const c = await cobrando();
    await accion(c.ref, 'pagar');
    expect(await accion(c.ref, 'contracargo', { montoCents: 210000 })).toEqual({ avisos: [200] });
    expect((await db.select().from(gatewayEvent).where(eq(gatewayEvent.type, 'contracargo')))[0]).toMatchObject({ result: 'no_cuadra', note: NOTAS_AVISO.contracargo, paymentId: c.paymentId });
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'aviso_no_cuadra' }]);
    expect((await pago()).status).toBe('pagado');
  });

  it('un reembolso hecho y luego revertido: su comprobante queda cancelado y va a «Por revisar»', async () => {
    const c = await cobrando();
    await accion(c.ref, 'pagar');
    const refundId = await reembolsoPasarelaDePrueba(db, { saleId: c.saleId, paymentId: c.paymentId, montoCents: 50000, now: NOW });
    const pedido = await conductorSimulado(db, { llave: LLAVE }).reembolsar({ referenciaPago: c.ref, montoCents: 50000, reembolsoId: refundId });
    await db.update(refund).set({ providerRef: pedido.referencia }).where(eq(refund.id, refundId));
    expect(await accion(pedido.referencia!, 'reembolso_hecho')).toEqual({ avisos: [200] });
    expect((await db.select().from(refund))[0].status).toBe('hecho');
    expect(await accion(pedido.referencia!, 'reembolso_revertido')).toEqual({ avisos: [200] });
    expect((await db.select().from(refund))[0].status).toBe('fallido');
    expect(await db.select({ status: receipt.status }).from(receipt).where(eq(receipt.kind, 'devolucion'))).toEqual([{ status: 'cancelado' }]);
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'reembolso_fallido' }]);
  });

  it('una firma alterada: 400; en producción: 404 aunque la firma valga y esté la variable de prueba (I9)', async () => {
    const cuerpo = JSON.stringify({ id: 'sim-ev-1', tipo: 'otro' });
    const firmado = new Headers({ [FIRMA_SIMULADO]: firmarSimulado(cuerpo, LLAVE) });
    expect((await recibirAviso(db, { proveedor: 'simulado', cuerpo: cuerpo.replace('otro', 'cobro.pagado'), encabezados: firmado }, NOW)).status).toBe(400);
    vi.stubEnv('PAGOS_SIMULADO_PERMITIR', '1'); // «la variable de prueba» de la §18: aun con ella, 404
    vi.stubEnv('NODE_ENV', 'production');
    expect((await recibirAviso(db, { proveedor: 'simulado', cuerpo, encabezados: firmado }, NOW)).status).toBe(404);
    expect(await db.select().from(gatewayEvent)).toEqual([]);
  });
});
