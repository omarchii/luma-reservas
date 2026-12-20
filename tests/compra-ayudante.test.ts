import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { payment, paymentHold, sale } from '@/db/schema';
import { at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';

/* G1 del 3b: el ayudante único de la compra arma filas que la base acepta, con la forma que esperan K, N y X1. */
const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let ana: string;
let clase: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  clase = await makeClass(db, studio, '2026-11-24', '08:00');
});

describe('compraDePrueba y pagarCompraDePrueba (G1)', () => {
  it('por omisión: abierta a 30 minutos, pago pendiente con referencia y, con clase, su lugar a 10 minutos', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: NOW, classId: clase, reformerId: studio.reformers[2].id });
    const [v] = await db.select().from(sale).where(eq(sale.id, c.saleId));
    expect(v).toMatchObject({ channel: 'en_linea', status: 'abierta', classId: clase, termsVersion: 'prueba', expiresAt: new Date(NOW.getTime() + 30 * 60_000) });
    const [p] = await db.select().from(payment).where(eq(payment.id, c.paymentId));
    expect(p).toMatchObject({ status: 'pendiente', providerRef: c.referencia });
    expect(c.referencia).toMatch(/^ch_/);
    const [l] = await db.select().from(paymentHold).where(eq(paymentHold.id, c.holdId!));
    expect(l).toMatchObject({ status: 'apartado', createdAt: NOW, expiresAt: new Date(NOW.getTime() + 10 * 60_000) });
  });

  it('`pendiente: {}` sin referencia; `pendiente: null` sin pago; `lugar: null` sin lugar; sin clase, sin lugar', async () => {
    const a = await compraDePrueba(db, { studentId: ana, now: NOW, pendiente: {} });
    expect([a.referencia, a.holdId]).toEqual([null, null]);
    const b = await compraDePrueba(db, { studentId: ana, now: NOW, status: 'vencida', pendiente: null, classId: clase, reformerId: studio.reformers[1].id, lugar: null });
    expect([b.paymentId, b.holdId]).toEqual([null, null]);
  });

  it('pagarCompraDePrueba pasa por aplicarAvisoTx con la pasarela confirmando', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: NOW });
    expect(await pagarCompraDePrueba(db, c, new Date(NOW.getTime() + 60_000))).toMatchObject({ result: 'aplicado', paymentId: c.paymentId });
    const [v] = await db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId));
    expect(v.status).toBe('pagada');
  });
});
