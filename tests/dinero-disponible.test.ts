import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import {
  CAJA_METHODS, EVENT_RESULTS, PAYMENT_METHODS, PAYMENT_STATUSES, RECEIPT_STATUSES, REFUND_METHODS, REFUND_STATUSES, SALE_STATUSES,
  packageType, payment, refund, sale, saleLine,
} from '@/db/schema';
import { bloquearPagos, bloquearReembolsos, bloquearVentas, candadoCaja } from '@/lib/dinero/candados';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { FLECHAS_AVISO, FLECHAS_PAGO, FLECHAS_RECIBO, FLECHAS_REEMBOLSO, FLECHAS_VENTA } from '@/lib/dinero/estados';
import { FORMAS_DEVOLUCION, FORMAS_RECIBO } from '@/lib/dinero/recibo-esquema';
import { DEFAULT_REGLAS_DINERO } from '@/lib/dinero/reglas';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { pagoEnLineaPagadoDePrueba, pagoPendienteDePrueba, ventaAbiertaDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let ana: string;
let gerencia: string;

beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  await db.insert(packageType).values({ key: '8', name: '8 clases', priceCents: 150000, classes: 8, validityDays: 30, sortOrder: 5 });
  ana = await makeStudent(db, 'Ana');
  gerencia = (await makeEquipo(db, 'duena')).id;
});

const ordenado = (xs: readonly string[]) => [...xs].sort();

/** Un reembolso hecho en caja: nace `hecho` (spec §4). */
const devolverEnCaja = (saleId: string, amountCents: number) =>
  db.insert(refund).values({
    saleId, saleLineId: null, paymentId: null, method: 'efectivo', amountCents, status: 'hecho', provider: null, providerRef: null,
    classesEffect: 'dejar', classesRemoved: 0, retryOf: null, note: 'Se lo devolvimos en caja', createdBy: gerencia, createdAt: NOW, doneAt: NOW,
  });

describe('los nombres de B1 son los del esquema (A1)', () => {
  it('estados y resultados', () => {
    expect(ordenado(Object.keys(FLECHAS_VENTA))).toEqual(ordenado(SALE_STATUSES));
    expect(ordenado(Object.keys(FLECHAS_PAGO))).toEqual(ordenado(PAYMENT_STATUSES));
    expect(ordenado(Object.keys(FLECHAS_REEMBOLSO))).toEqual(ordenado(REFUND_STATUSES));
    expect(ordenado(Object.keys(FLECHAS_RECIBO))).toEqual(ordenado(RECEIPT_STATUSES));
    expect(ordenado(Object.keys(FLECHAS_AVISO))).toEqual(ordenado(EVENT_RESULTS));
  });

  it('las formas del recibo y de la caja', () => {
    expect(ordenado(FORMAS_RECIBO)).toEqual(ordenado([...new Set([...PAYMENT_METHODS, ...REFUND_METHODS])]));
    expect(ordenado(FORMAS_DEVOLUCION)).toEqual(ordenado(REFUND_METHODS));
    expect(DEFAULT_REGLAS_DINERO.caja.formas).toEqual([...CAJA_METHODS]);
  });
});

describe('dinero disponible de una venta (spec §5.2): pagado − traspasado − reembolsado', () => {
  it('una venta de caja: todo lo pagado está disponible', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', pagos: [{ method: 'efectivo', amountCents: 100000 }, { method: 'terminal', amountCents: 110000 }], now: NOW });
    expect(await dineroDeVenta(db, v.saleId)).toEqual({ pagadoCents: 210000, excesoCents: 0, traspasadoCents: 0, reembolsadoCents: 0, disponibleCents: 210000 });
  });

  it('lo devuelto resta; un reembolso a la pasarela cuenta mientras está pendiente y deja de contar si queda fallido', async () => {
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: 'ref-1' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId!, now: NOW });
    const [r] = await db
      .insert(refund)
      .values({
        saleId: v.saleId, saleLineId: null, paymentId: v.paymentId, method: 'pasarela', amountCents: 50000, status: 'pendiente', provider: 'simulado',
        providerRef: null, classesEffect: 'dejar', classesRemoved: 0, retryOf: null, note: 'Le devolvemos una parte', createdBy: gerencia, createdAt: NOW,
      })
      .returning({ id: refund.id });
    expect((await dineroDeVenta(db, v.saleId)).disponibleCents).toBe(160000);
    await db.update(refund).set({ status: 'fallido', failureCode: 'rechazado' }).where(eq(refund.id, r.id));
    expect((await dineroDeVenta(db, v.saleId)).disponibleCents).toBe(210000);
    await devolverEnCaja(v.saleId, 30000);
    expect(await dineroDeVenta(db, v.saleId)).toEqual({ pagadoCents: 210000, excesoCents: 0, traspasadoCents: 0, reembolsadoCents: 30000, disponibleCents: 180000 });
  });

  it('un pago de más cuenta en lo disponible, para poder devolverlo (B2)', async () => {
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: 'ref-1' } });
    // El primero vence (ella reintenta), el segundo paga la venta y el primero llega tarde: entra de más.
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, v.paymentId!));
    const segundo = await pagoPendienteDePrueba(db, { saleId: v.saleId, amountCents: v.totalCents, referencia: 'ref-2', now: NOW });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: segundo, now: NOW });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId!, excess: true, now: NOW });
    expect(await dineroDeVenta(db, v.saleId)).toEqual({ pagadoCents: 420000, excesoCents: 210000, traspasadoCents: 0, reembolsadoCents: 0, disponibleCents: 420000 });
  });

  it('rehacer de $2,100 mixto a $1,500 (el ejemplo de la spec §11.2): la vieja queda en cero y la nueva con su total', async () => {
    const vieja = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', pagos: [{ method: 'efectivo', amountCents: 100000 }, { method: 'terminal', amountCents: 110000 }], now: NOW });
    const [efectivo, terminal] = vieja.paymentIds;
    const nuevaId = randomUUID();
    await db.transaction(async (tx) => {
      const [t] = await tx.select().from(packageType).where(eq(packageType.key, '8'));
      await tx.insert(sale).values({
        id: nuevaId, studentId: ana, buyerName: null, channel: 'caja', status: 'pagada', listTotalCents: 150000, discountCents: 0, totalCents: 150000,
        cortesia: false, expiresAt: null, createdBy: gerencia, createdAt: NOW, paidAt: NOW, migrated: false,
      });
      await tx.insert(saleLine).values({
        saleId: nuevaId, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays,
        isTrial: false, listPriceCents: 150000, discountCents: 0, totalCents: 150000, cortesia: false,
      });
      // T = mín(2,100, 1,500): primero la terminal, luego el efectivo; lo que sobra queda en caja y se devuelve.
      await tx.insert(payment).values([
        { saleId: nuevaId, method: 'traspaso', amountCents: 110000, status: 'pagado', provider: null, providerRef: null, excess: false, fromPaymentId: terminal, originPaymentId: terminal, registeredBy: gerencia, createdAt: NOW, paidAt: NOW },
        { saleId: nuevaId, method: 'traspaso', amountCents: 40000, status: 'pagado', provider: null, providerRef: null, excess: false, fromPaymentId: efectivo, originPaymentId: efectivo, registeredBy: gerencia, createdAt: NOW, paidAt: NOW },
      ]);
      await tx
        .update(sale)
        .set({ status: 'anulada', voidedAt: NOW, voidedBy: gerencia, voidKind: 'rehecha', voidNote: 'Cambió de paquete', replacedBy: nuevaId })
        .where(eq(sale.id, vieja.saleId));
      await tx.insert(refund).values({
        saleId: vieja.saleId, saleLineId: null, paymentId: null, method: 'efectivo', amountCents: 60000, status: 'hecho', provider: null, providerRef: null,
        classesEffect: 'dejar', classesRemoved: 0, retryOf: null, note: 'La diferencia, en efectivo', createdBy: gerencia, createdAt: NOW, doneAt: NOW,
      });
    });
    expect(await dineroDeVenta(db, vieja.saleId)).toEqual({ pagadoCents: 210000, excesoCents: 0, traspasadoCents: 150000, reembolsadoCents: 60000, disponibleCents: 0 });
    expect(await dineroDeVenta(db, nuevaId)).toEqual({ pagadoCents: 150000, excesoCents: 0, traspasadoCents: 0, reembolsadoCents: 0, disponibleCents: 150000 });
  });

  it('la base dice lo mismo: devolver justo lo disponible pasa; un centavo más, no', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '3', now: NOW });
    await devolverEnCaja(v.saleId, 50000);
    const { disponibleCents } = await dineroDeVenta(db, v.saleId);
    expect(disponibleCents).toBe(10000);
    await expect(devolverEnCaja(v.saleId, disponibleCents + 1)).rejects.toThrow();
    await devolverEnCaja(v.saleId, disponibleCents);
    expect((await dineroDeVenta(db, v.saleId)).disponibleCents).toBe(0);
  });

  it('con un id que no existe o que no es uuid, todo en cero', async () => {
    const cero = { pagadoCents: 0, excesoCents: 0, traspasadoCents: 0, reembolsadoCents: 0, disponibleCents: 0 };
    expect(await dineroDeVenta(db, randomUUID())).toEqual(cero);
    expect(await dineroDeVenta(db, 'no-es-un-id')).toEqual(cero);
  });
});

describe('bloquear ventas, pagos y reembolsos (las carreras, en tests/pg/dinero-candados.pg.test.ts)', () => {
  it('devuelve las que existen, de menor a mayor y sin repetir; lo que no existe o no es un id queda fuera', async () => {
    const a = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: {} });
    const b = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '3', minutos: 30, now: NOW });
    const [menor, mayor] = [a.saleId, b.saleId].sort();
    const ventas = await db.transaction((tx) => bloquearVentas(tx, [mayor, 'no-es-un-id', randomUUID(), menor, mayor]));
    expect([...ventas.keys()]).toEqual([menor, mayor]);
    expect(ventas.get(a.saleId)!.status).toBe('abierta');
    const pagos = await db.transaction((tx) => bloquearPagos(tx, [a.paymentId!, randomUUID()]));
    expect([...pagos.keys()]).toEqual([a.paymentId]);
    expect(await db.transaction((tx) => bloquearReembolsos(tx, []))).toEqual(new Map());
  });

  it('el candado de caja se toma en sus dos modos', async () => {
    await db.transaction(async (tx) => {
      await candadoCaja(tx, 'compartido');
      await candadoCaja(tx, 'compartido');
    });
    await db.transaction((tx) => candadoCaja(tx, 'exclusivo'));
  });
});
