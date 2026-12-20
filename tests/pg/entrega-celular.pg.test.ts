import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { moneyReview, packageType, payment, sale, saleLine, student } from '@/db/schema';
import { inBookingTx, lockStudentRow } from '@/lib/booking/core';
import { MUESTRA_YA_USADA, candadoCelularMuestra } from '@/lib/booking/muestra';
import { grantPackageTx } from '@/lib/booking/packages';
import { bloquearVentas } from '@/lib/dinero/candados';
import { candadoMuestraDeVentaTx, entregarVentaTx } from '@/lib/dinero/entrega';
import { SISTEMA, at, makeStudent, makeStudio } from '../helpers/booking';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { lockWaiters } = overlapTools(() => ctx);

/** Una alumna con su celular y una compra en línea de la muestra, ya `pagada` (como la deja el cobro). */
async function ventaDeMuestra(nombre: string, phone: string): Promise<{ ana: string; saleId: string }> {
  const ana = await makeStudent(ctx.db, nombre);
  await ctx.db.update(student).set({ phone }).where(eq(student.id, ana));
  const [t] = await ctx.db.select().from(packageType).where(eq(packageType.key, 'muestra'));
  const saleId = randomUUID();
  await ctx.db.transaction(async (tx) => {
    await tx.insert(sale).values({
      id: saleId, studentId: ana, channel: 'en_linea', status: 'pagada', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents,
      cortesia: false, expiresAt: new Date(NOW.getTime() + 30 * 60_000), createdAt: NOW, paidAt: NOW, termsVersion: 'prueba',
    });
    await tx.insert(saleLine).values({
      saleId, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: true,
      listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false,
    });
    await tx.insert(payment).values({ saleId, method: 'en_linea', amountCents: t.priceCents, status: 'pagado', provider: 'simulado', providerRef: `ref-${saleId}`, createdAt: NOW, paidAt: NOW });
  });
  return { ana, saleId };
}

/** La entrega por la pasarela en el orden de E2: alumna, celular, venta. */
const entregarPorLaPasarela = (ana: string, saleId: string) =>
  inBookingTx(ctx.newDb(), async (tx) => {
    await lockStudentRow(tx, ana);
    await candadoMuestraDeVentaTx(tx, saleId, ana);
    await bloquearVentas(tx, [saleId]);
    return entregarVentaTx(tx, { saleId, modo: 'pasarela', actor: SISTEMA }, NOW);
  });

/**
 * Otra conexión toma el celular de `studentId` y, dentro de esa misma transacción, hace `mientras` (nada, o dar la
 * muestra a otra cuenta); se queda con el candado hasta `soltar()`.
 */
async function conElCelularTomado(studentId: string, mientras: (tx: Tx) => Promise<unknown> = async () => {}) {
  let soltar!: () => void;
  const puerta = new Promise<void>((r) => (soltar = r));
  let tomado!: () => void;
  const listo = new Promise<void>((r) => (tomado = r));
  const termina = ctx.newDb().transaction(async (tx) => {
    await candadoCelularMuestra(tx, studentId);
    await mientras(tx);
    tomado();
    await puerta;
  });
  await listo;
  return { soltar, termina };
}

describe('el celular antes que la venta (spec 3b §7)', () => {
  it('con el celular tomado, la entrega por la pasarela espera sin haber bloqueado la venta; al soltarlo, entrega', async () => {
    const { ana, saleId } = await ventaDeMuestra('Ana Celular', '+52 998 111 5560');
    // Otra conexión con el celular tomado (la caja del 3b-1 cancelando una compra abierta lo tendría así).
    const celular = await conElCelularTomado(ana);
    const entrega = entregarPorLaPasarela(ana, saleId);
    try {
      await lockWaiters(1);
      // La venta sigue libre: otra conexión la puede bloquear sin esperar.
      await ctx.newDb().transaction(async (tx) => {
        expect(await tx.select({ id: sale.id }).from(sale).where(eq(sale.id, saleId)).for('update', { noWait: true })).toEqual([{ id: saleId }]);
      });
    } finally {
      celular.soltar();
      await celular.termina;
    }
    expect(await entrega).toMatchObject({ entregados: 1, sinEntregar: 0 });
  });

  it('otra cuenta con su mismo celular toma la muestra mientras se entrega: la entrega espera, la ve y la deja sin entregar, en «Por revisar»', async () => {
    const { ana, saleId } = await ventaDeMuestra('Ana Carrera', '+52 998 111 5570');
    const otra = await makeStudent(ctx.db, 'Otra Carrera');
    await ctx.db.update(student).set({ phone: '529981115570' }).where(eq(student.id, otra));
    // La otra cuenta toma el celular y recibe la muestra en la misma transacción; todavía no la suelta.
    const celular = await conElCelularTomado(otra, (tx) => grantPackageTx(tx, SISTEMA, { studentId: otra, typeKey: 'muestra' }, NOW));
    const entrega = entregarPorLaPasarela(ana, saleId);
    try {
      // La entrega ya empezó y espera el celular: el paquete de la otra todavía no se ve.
      await lockWaiters(1);
    } finally {
      celular.soltar();
      await celular.termina;
    }
    expect(await entrega).toMatchObject({ entregados: 0, sinEntregar: 1 });
    const [l] = await ctx.db.select().from(saleLine).where(eq(saleLine.saleId, saleId));
    expect(l).toMatchObject({ packageId: null, deliveryIssue: MUESTRA_YA_USADA });
    expect(await ctx.db.select().from(moneyReview).where(eq(moneyReview.saleId, saleId))).toMatchObject([{ kind: 'sin_entregar', saleLineId: l.id, reviewedAt: null }]);
  });
});
