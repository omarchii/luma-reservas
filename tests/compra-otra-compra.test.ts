import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { moneyReview, payment, refund, sale, saleLine } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { compraParaAlumna } from '@/lib/compra/leer';
import { otraSinEntregar, otrasComprasPagadas } from '@/lib/compra/otra-compra';
import { recibosDeAlumna } from '@/lib/compra/recibos';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { reembolsoPasarelaDePrueba } from './helpers/dinero';

/*
 * U1 de los arreglos de U4 (DIBUJO-u): el pago de más de una compra cerrada cuando su otra compra está pagada y sin entregar.
 * La marca la escribe `cobroPagadoTx` por el camino de verdad (el aviso tardío, confirmado), con la misma función que leen
 * Pago y Pagos y recibos. Lo único que la pasarela deja sin entregar es la muestra de quien ya la tomó, que hoy no se vende
 * en línea: por eso la otra compra es de muestra y se arma con `compraDePrueba`.
 */
const T0 = at('2026-11-23', '10:00');
const min = (n: number) => new Date(T0.getTime() + n * 60_000);
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});

/** La compra A, cerrada a los 5 minutos con su pago vencido sin confirmar. */
async function cerradaA(status: 'cancelada' | 'vencida' = 'cancelada', cuando = T0) {
  const a = await compraDePrueba(db, { studentId: ana, now: cuando });
  const cierre = new Date(cuando.getTime() + 5 * 60_000);
  await db.update(payment).set({ status: 'vencido', closedAt: cierre, gatewayState: 'sin_respuesta' }).where(eq(payment.id, a.paymentId));
  await db.update(sale).set({ status, closedAt: cierre }).where(eq(sale.id, a.saleId));
  return a;
}
/** Otra compra pagada en línea; `sinEntregar`: la muestra de quien ya la tomó. */
async function otra(cuando: Date, sinEntregar = false) {
  if (sinEntregar) await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, min(-600));
  const b = await compraDePrueba(db, { studentId: ana, now: cuando, typeKey: sinEntregar ? 'muestra' : '12' });
  expect(await pagarCompraDePrueba(db, b, new Date(cuando.getTime() + 60_000))).toMatchObject({ result: 'aplicado' });
  const [l] = await db.select({ p: saleLine.packageId, d: saleLine.deliveryIssue }).from(saleLine).where(eq(saleLine.saleId, b.saleId));
  expect([l.p === null, l.d === null]).toEqual(sinEntregar ? [true, false] : [false, true]);
  return b;
}
const pagarTarde = async (a: Awaited<ReturnType<typeof cerradaA>>) => {
  expect(await pagarCompraDePrueba(db, a, min(20))).toMatchObject({ result: 'aplicado' });
  expect((await db.select({ e: payment.excess }).from(payment).where(eq(payment.id, a.paymentId)))[0]).toEqual({ e: true });
  expect(await db.select({ k: moneyReview.kind }).from(moneyReview).where(eq(moneyReview.paymentId, a.paymentId))).toEqual([{ k: 'pago_de_mas' }]);
};
const vista = async (saleId: string) => (await compraParaAlumna(db, ana, saleId, min(30)))?.vista;
const enLista = async (saleId: string) => (await recibosDeAlumna(db, ana, min(30))).find((r) => r.saleId === saleId);
const ventas = (...ids: string[]) => db.select().from(sale).then((vs) => vs.filter((v) => ids.includes(v.id)));
describe('U1: el pago de más con la otra compra pagada y sin entregar', () => {
  it.each(['cancelada', 'vencida'] as const)('%s: en revisión en Pago y en la lista, sin prometer nada', async (status) => {
    const a = await cerradaA(status);
    const b = await otra(min(6), true);
    await pagarTarde(a);
    expect(await vista(a.saleId)).toMatchObject({ estado: 'cobrada_de_mas', enRevision: true, devolverCents: null, devueltoCents: null });
    expect(await enLista(a.saleId)).toMatchObject({ estado: 'en_revision', folio: null, deMasCents: a.totalCents });
    expect(await enLista(b.saleId)).toMatchObject({ estado: 'sin_entregar' });
  });

  it('con la otra entregada desde el principio: lo de siempre', async () => {
    const a = await cerradaA();
    await otra(min(6));
    await pagarTarde(a);
    expect(await vista(a.saleId)).toMatchObject({ enRevision: false, devolverCents: a.totalCents });
    expect(await enLista(a.saleId)).toMatchObject({ estado: 'cobrado_de_mas' });
  });

  // Un renglón con `delivery_issue` no recibe paquete después (`sale_line_inmutable`): la entregada solo puede ser otra compra.
  it('en cuanto una de las otras se entrega, vuelve lo aprobado antes', async () => {
    const a = await cerradaA();
    await otra(min(6), true);
    await pagarTarde(a);
    expect(await vista(a.saleId)).toMatchObject({ enRevision: true });
    await otra(min(21));
    expect(await vista(a.saleId)).toMatchObject({ enRevision: false, devolverCents: a.totalCents });
    expect(await enLista(a.saleId)).toMatchObject({ estado: 'cobrado_de_mas' });
  });

  it('una entregada de antes (no es «la otra compra») no cuenta: sigue en revisión', async () => {
    await otra(min(-60));
    const a = await cerradaA();
    await otra(min(6), true);
    await pagarTarde(a);
    expect(await vista(a.saleId)).toMatchObject({ enRevision: true });
    expect(await enLista(a.saleId)).toMatchObject({ estado: 'en_revision' });
  });

  it('con una parte devuelta sigue en revisión; devuelto todo, «Te devolvimos» sin decir que ya tenía su paquete', async () => {
    const a = await cerradaA();
    await otra(min(6), true);
    await pagarTarde(a);
    const devolver = async (montoCents: number, referencia: string) => {
      const id = await reembolsoPasarelaDePrueba(db, { saleId: a.saleId, paymentId: a.paymentId, montoCents, referencia, now: min(22) });
      await db.update(refund).set({ status: 'hecho', doneAt: min(23) }).where(eq(refund.id, id));
    };
    await devolver(60_000, 're_1');
    expect(await vista(a.saleId)).toMatchObject({ enRevision: true, devolverCents: null });
    expect(await enLista(a.saleId)).toMatchObject({ estado: 'en_revision', devueltoCents: 60_000 });
    await devolver(a.totalCents - 60_000, 're_2');
    expect(await vista(a.saleId)).toMatchObject({ enRevision: false, devolverCents: null, devueltoCents: a.totalCents, otraSinEntregar: true });
    expect(await enLista(a.saleId)).toMatchObject({ estado: 'cobrado_de_mas', devueltoCents: a.totalCents });
    // En cuanto una de las otras se entrega, la frase completa de siempre.
    await otra(min(24));
    const entregada = await vista(a.saleId);
    expect(entregada).toMatchObject({ devueltoCents: a.totalCents });
    expect(entregada).not.toHaveProperty('otraSinEntregar');
  });
});

describe('otrasComprasPagadas: el criterio de «la otra compra»', () => {
  it('cuenta la creada desde la más temprana entre la creación y el cierre; ni la de antes, ni la de otra alumna, ni la abierta', async () => {
    const vieja = await otra(min(-60));
    const a = await cerradaA();
    const bea = await makeStudent(db, 'Bea');
    const deBea = await compraDePrueba(db, { studentId: bea, now: min(6) });
    await pagarCompraDePrueba(db, deBea, min(7));
    await compraDePrueba(db, { studentId: ana, now: min(9) });
    expect((await otrasComprasPagadas(db, await ventas(a.saleId))).size).toBe(0);
    const b = await otra(min(6));
    const m = await otrasComprasPagadas(db, await ventas(a.saleId, vieja.saleId, b.saleId));
    // Solo la cerrada sale en el mapa; las pagadas no tienen «otra compra».
    expect([...m]).toEqual([[a.saleId, [{ id: b.saleId, entregada: true, sinEntregar: false }]]]);
  });

  it('la que la canceló empezó antes que ella (dos aparatos): manda el cierre', async () => {
    const b = await otra(min(-1));
    const a = await compraDePrueba(db, { studentId: ana, now: T0, status: 'cancelada' });
    expect((await otrasComprasPagadas(db, await ventas(a.saleId))).size).toBe(0);
    const [v] = await ventas(a.saleId);
    expect([...(await otrasComprasPagadas(db, [{ ...v, closedAt: min(-1) }])).get(a.saleId)!].map((o) => o.id)).toEqual([b.saleId]);
  });

  it('una sola consulta para varias ventas cerradas, y ninguna si no hay cerradas', async () => {
    const a1 = await cerradaA();
    const a2 = await cerradaA('vencida', min(10));
    const b = await otra(min(6));
    const c = await otra(min(16));
    let consultas = 0;
    const contada = new Proxy(db, { get: (t, k, r) => (k === 'select' ? (consultas++, t.select.bind(t)) : Reflect.get(t, k, r)) }) as Db;
    const filas = await ventas(a1.saleId, a2.saleId, b.saleId);
    const m = await otrasComprasPagadas(contada, filas);
    expect(consultas).toBe(1);
    expect(m.get(a1.saleId)!.map((o) => o.id).sort()).toEqual([b.saleId, c.saleId].sort());
    expect(m.get(a2.saleId)!.map((o) => o.id)).toEqual([c.saleId]);
    await otrasComprasPagadas(contada, await ventas(b.saleId));
    expect(consultas).toBe(1);
  });

  it('otraSinEntregar: sin otras, no; pagada sin paquete y sin su detalle, tampoco', () => {
    const o = (entregada: boolean, sinEntregar: boolean) => ({ id: 'x', entregada, sinEntregar });
    expect(otraSinEntregar(undefined)).toBe(false);
    expect(otraSinEntregar([])).toBe(false);
    expect(otraSinEntregar([o(false, false)])).toBe(false);
    expect(otraSinEntregar([o(false, true)])).toBe(true);
    expect(otraSinEntregar([o(false, true), o(false, false)])).toBe(true);
    expect(otraSinEntregar([o(false, true), o(true, false)])).toBe(false);
  });
});
