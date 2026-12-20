import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { moneyReview, payment, sale, saleLine, studentPackage } from '@/db/schema';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from '../helpers/compra';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools } from './overlap';

/*
 * Spec 3 §7 (respuesta del usuario A1, 2026-12-20; plan de la compra en el panel, T1, y arreglo 10 de su revisión), de
 * verdad en Postgres: el aviso tardío de la compra A (cancelada al empezar la B) y el de la B llegan a la vez. Los dos
 * caminos toman el candado de la misma alumna (`lockStudentRow`) y una venta en línea solo pasa a `pagada` en
 * `cobroPagadoTx`: decide el orden en que pasan ese candado. B primero: A es pago de más (un paquete, un «Por revisar»).
 * A primero: se entregan las dos (lo de hoy; el orden contrario queda anotado, sin cubrir). Nunca las dos ven a la otra
 * «sin pagar» con B ya pagada.
 */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());
const { overlap } = overlapTools(() => ctx);
const T0 = at('2026-11-23', '10:00');
const min = (n: number) => new Date(T0.getTime() + n * 60_000);

async function preparar(nombre: string, como: 'cancelada' | 'vencida' = 'cancelada') {
  const ana = await makeStudent(ctx.db, nombre);
  // A: la que `crearTx` canceló al empezar la B, con el mismo `now` (min 5), o la que el reloj venció a esa hora (M5,
  // `closed_at` también); su pago vencido sin confirmar.
  const a = await compraDePrueba(ctx.db, { studentId: ana, now: T0 });
  await ctx.db.update(payment).set({ status: 'vencido', closedAt: min(5), gatewayState: 'sin_respuesta' }).where(eq(payment.id, a.paymentId));
  await ctx.db.update(sale).set({ status: como, closedAt: min(5) }).where(eq(sale.id, a.saleId));
  // B: la nueva, abierta con su pago pendiente.
  const b = await compraDePrueba(ctx.db, { studentId: ana, now: min(5) });
  return {
    ana,
    a,
    b,
    pagarA: () => pagarCompraDePrueba(ctx.newDb(), a, min(8), min(8)),
    pagarB: () => pagarCompraDePrueba(ctx.newDb(), b, min(7), min(8)),
  };
}

const paquetes = async (studentId: string) => (await ctx.db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, studentId))).length;
const revisionDe = (saleId: string) => ctx.db.select({ kind: moneyReview.kind, paymentId: moneyReview.paymentId }).from(moneyReview).where(eq(moneyReview.saleId, saleId));
const ventaDe = async (id: string) => (await ctx.db.select({ status: sale.status }).from(sale).where(eq(sale.id, id)))[0];
const pagoDe = async (id: string) => (await ctx.db.select({ status: payment.status, excess: payment.excess }).from(payment).where(eq(payment.id, id)))[0];
const entregado = async (saleLineId: string) => (await ctx.db.select({ p: saleLine.packageId }).from(saleLine).where(eq(saleLine.id, saleLineId)))[0]?.p ?? null;

describe('el aviso tardío de la compra cancelada contra el de la que la canceló (T1)', () => {
  it('B pasa el candado de la alumna primero: A es pago de más, un solo paquete', async () => {
    const { ana, a, b, pagarA, pagarB } = await preparar('Ana');
    const r = await overlap(holdStudent(ana), [pagarB, pagarA], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.result : null))).toEqual(['aplicado', 'aplicado']);

    expect(await ventaDe(b.saleId)).toEqual({ status: 'pagada' });
    expect(await ventaDe(a.saleId)).toEqual({ status: 'cancelada' });
    expect(await pagoDe(a.paymentId)).toEqual({ status: 'pagado', excess: true });
    expect(await entregado(a.saleLineId)).toBeNull();
    expect(await paquetes(ana)).toBe(1);
    expect(await revisionDe(a.saleId)).toEqual([{ kind: 'pago_de_mas', paymentId: a.paymentId }]);
    expect(await revisionDe(b.saleId)).toEqual([]);
  });

  it('A pasa el candado primero, con la B sin pagar: se entregan las dos (lo de hoy, anotado)', async () => {
    const { ana, a, b, pagarA, pagarB } = await preparar('Bea');
    const r = await overlap(holdStudent(ana), [pagarA, pagarB], { inOrder: true });
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.result : x.reason))).toEqual(['aplicado', 'aplicado']);

    expect(await ventaDe(a.saleId)).toEqual({ status: 'pagada' });
    expect(await ventaDe(b.saleId)).toEqual({ status: 'pagada' });
    expect(await pagoDe(a.paymentId)).toEqual({ status: 'pagado', excess: false });
    expect(await pagoDe(b.paymentId)).toEqual({ status: 'pagado', excess: false });
    expect(await paquetes(ana)).toBe(2);
    expect(await revisionDe(a.saleId)).toEqual([]);
    expect(await revisionDe(b.saleId)).toEqual([]);
  });

  it('las dos a la vez, sin orden: o un paquete con su «Por revisar» o dos sin él, nunca otra cosa', async () => {
    const { ana, a, b, pagarA, pagarB } = await preparar('Cata');
    const r = await overlap(holdStudent(ana), [pagarA, pagarB]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const n = await paquetes(ana);
    const revisiones = await revisionDe(a.saleId);
    expect(await ventaDe(b.saleId)).toEqual({ status: 'pagada' });
    if ((await ventaDe(a.saleId))?.status === 'cancelada') {
      expect(n).toBe(1);
      expect(revisiones).toEqual([{ kind: 'pago_de_mas', paymentId: a.paymentId }]);
    } else {
      expect(await ventaDe(a.saleId)).toEqual({ status: 'pagada' });
      expect(n).toBe(2);
      expect(revisiones).toEqual([]);
    }
  });
});

describe('el aviso tardío de la compra vencida contra el de la compra nueva (T1, M5)', () => {
  it('la nueva pasa el candado de la alumna primero: la vencida es pago de más, un solo paquete', async () => {
    const { ana, a, b, pagarA, pagarB } = await preparar('Dana', 'vencida');
    const r = await overlap(holdStudent(ana), [pagarB, pagarA], { inOrder: true });
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.result : x.reason))).toEqual(['aplicado', 'aplicado']);

    expect(await ventaDe(b.saleId)).toEqual({ status: 'pagada' });
    expect(await ventaDe(a.saleId)).toEqual({ status: 'vencida' });
    expect(await pagoDe(a.paymentId)).toEqual({ status: 'pagado', excess: true });
    expect(await entregado(a.saleLineId)).toBeNull();
    expect(await paquetes(ana)).toBe(1);
    expect(await revisionDe(a.saleId)).toEqual([{ kind: 'pago_de_mas', paymentId: a.paymentId }]);
    expect(await revisionDe(b.saleId)).toEqual([]);
  });
});
