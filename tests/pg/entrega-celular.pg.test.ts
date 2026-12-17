import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { packageType, payment, sale, saleLine, student } from '@/db/schema';
import { inBookingTx, lockStudentRow } from '@/lib/booking/core';
import { candadoCelularMuestra } from '@/lib/booking/muestra';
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

describe('el celular antes que la venta (spec 3b §7)', () => {
  it('con el celular tomado, la entrega por la pasarela espera sin haber bloqueado la venta; al soltarlo, entrega', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Celular');
    await ctx.db.update(student).set({ phone: '+52 998 111 5560' }).where(eq(student.id, ana));
    const [t] = await ctx.db.select().from(packageType).where(eq(packageType.key, 'muestra'));
    const saleId = randomUUID();
    await ctx.db.transaction(async (tx) => {
      await tx.insert(sale).values({
        id: saleId, studentId: ana, channel: 'en_linea', status: 'pagada', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents,
        cortesia: false, expiresAt: new Date(NOW.getTime() + 30 * 60_000), createdAt: NOW, paidAt: NOW,
      });
      await tx.insert(saleLine).values({
        saleId, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: true,
        listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false,
      });
      await tx.insert(payment).values({ saleId, method: 'en_linea', amountCents: t.priceCents, status: 'pagado', provider: 'simulado', providerRef: `ref-${saleId}`, createdAt: NOW, paidAt: NOW });
    });
    // Otra conexión con el celular tomado (la caja del 3b-1 cancelando una compra abierta lo tendría así).
    let soltar!: () => void;
    const puerta = new Promise<void>((r) => (soltar = r));
    let tomado!: () => void;
    const listo = new Promise<void>((r) => (tomado = r));
    const conCelular = ctx.newDb().transaction(async (tx) => {
      await candadoCelularMuestra(tx, ana);
      tomado();
      await puerta;
    });
    await listo;
    const entrega = inBookingTx(ctx.newDb(), async (tx) => {
      await lockStudentRow(tx, ana);
      await candadoMuestraDeVentaTx(tx, saleId, ana);
      await bloquearVentas(tx, [saleId]);
      return entregarVentaTx(tx, { saleId, modo: 'pasarela', actor: SISTEMA }, NOW);
    });
    try {
      await lockWaiters(1);
      // La venta sigue libre: otra conexión la puede bloquear sin esperar.
      await ctx.newDb().transaction(async (tx) => {
        expect(await tx.select({ id: sale.id }).from(sale).where(eq(sale.id, saleId)).for('update', { noWait: true })).toEqual([{ id: saleId }]);
      });
    } finally {
      soltar();
      await conCelular;
    }
    expect(await entrega).toMatchObject({ entregados: 1, sinEntregar: 0 });
  });
});
