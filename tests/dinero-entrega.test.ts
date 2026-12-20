import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { moneyReview, packageType, payment, receipt, sale, saleLine, student, studentPackage } from '@/db/schema';
import { inBookingTx, lockStudentRow } from '@/lib/booking/core';
import { MUESTRA_YA_USADA } from '@/lib/booking/muestra';
import { MUESTRA_UNA_VEZ, grantPackage } from '@/lib/booking/packages';
import { bloquearVentas } from '@/lib/dinero/candados';
import { candadoMuestraDeVentaTx, entregarVentaTx } from '@/lib/dinero/entrega';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * La entrega (spec del dinero, §7): la copia del renglón, con origen `venta`, ligada al renglón, y el recibo. En caja lo
 * que no se puede entregar lanza; por la pasarela queda sin entregar y en «Por revisar», y el cobro se queda (B5).
 */
const NOW = at('2026-11-23', '10:00');
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});

type Opciones = { typeKey: string; canal: 'caja' | 'en_linea'; estado?: 'pagada' | 'abierta'; cortesia?: boolean; kind?: 'paquete' | 'regalo'; pagadaEn?: Date };
/**
 * Una venta con un renglón, como la deja el cobro: `pagada` con su pago (efectivo en caja; en línea, del simulado) o
 * `abierta` sin pagos. `pagadaEn`: la hora del cobro (`sale.paid_at` y `payment.paid_at`; E2 pone ahí `cobradoEn`).
 */
async function venta(o: Opciones): Promise<{ saleId: string; lineaId: string }> {
  const [t] = await db.select().from(packageType).where(eq(packageType.key, o.typeKey));
  const saleId = randomUUID();
  const total = o.cortesia ? 0 : t.priceCents;
  const pagada = (o.estado ?? 'pagada') === 'pagada';
  const pagadaEn = o.pagadaEn ?? NOW;
  let lineaId = '';
  await db.transaction(async (tx) => {
    await tx.insert(sale).values({
      id: saleId, studentId: ana, channel: o.canal, status: pagada ? 'pagada' : 'abierta', listTotalCents: t.priceCents, discountCents: t.priceCents - total,
      totalCents: total, cortesia: !!o.cortesia, expiresAt: o.canal === 'caja' ? null : new Date(NOW.getTime() + 30 * 60_000), createdAt: NOW, paidAt: pagada ? pagadaEn : null,
      // `sale_terms_check` (3b, G1): toda venta en línea lleva la versión de los Términos.
      termsVersion: o.canal === 'en_linea' ? 'prueba' : null,
    });
    const [l] = await tx
      .insert(saleLine)
      .values({
        saleId, position: 1, kind: o.kind ?? 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: t.isTrial,
        listPriceCents: t.priceCents, discountCents: t.priceCents - total, totalCents: total, cortesia: !!o.cortesia,
      })
      .returning({ id: saleLine.id });
    lineaId = l.id;
    if (!pagada || total === 0) return;
    if (o.canal === 'caja') await tx.insert(payment).values({ saleId, method: 'efectivo', amountCents: total, status: 'pagado', createdAt: NOW, paidAt: pagadaEn });
    else await tx.insert(payment).values({ saleId, method: 'en_linea', amountCents: total, status: 'pagado', provider: 'simulado', providerRef: `ref-${saleId}`, createdAt: NOW, paidAt: pagadaEn });
  });
  return { saleId, lineaId };
}
/**
 * Como la llaman la caja y el aviso (E2): la alumna bloqueada (sin pedir su cuenta activa), el celular si trae muestra y
 * después la venta (el orden de la spec 3b §7).
 */
const entregar = (saleId: string, modo: 'caja' | 'pasarela', now = NOW) =>
  inBookingTx(db, async (tx) => {
    await lockStudentRow(tx, ana);
    await candadoMuestraDeVentaTx(tx, saleId, ana);
    await bloquearVentas(tx, [saleId]);
    return entregarVentaTx(tx, { saleId, modo, actor: SISTEMA }, now);
  });
const lineaDe = async (id: string) => (await db.select().from(saleLine).where(eq(saleLine.id, id)))[0];

describe('entregarVentaTx', () => {
  it('da el paquete de la copia aunque el tipo ya sea otro, con origen venta, lo liga al renglón y saca el recibo', async () => {
    const { saleId, lineaId } = await venta({ typeKey: '12', canal: 'caja' });
    await db.update(packageType).set({ classes: 14, name: '14 clases', validityDays: 45 }).where(eq(packageType.key, '12'));
    expect(await entregar(saleId, 'caja')).toEqual({ entregados: 1, sinEntregar: 0, recibo: { receiptId: expect.any(String), folio: 'L-0001' } });
    const l = await lineaDe(lineaId);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, l.packageId!));
    expect(p).toMatchObject({ studentId: ana, name: '12 clases', classes: 12, validityDays: 30, startsOn: '2026-11-23', expiresOn: '2026-12-23', origin: 'venta', createdBy: null });
    expect(await db.select().from(receipt)).toMatchObject([{ kind: 'pago', saleId, prefix: 'L-', number: 1, status: 'vigente' }]);
  });

  it('el recibo lleva el día del cobro, no el de la entrega: cobrado a las 23:50 y avisado a las 00:10 del día siguiente (revisión del dinero, 4)', async () => {
    const { saleId } = await venta({ typeKey: '12', canal: 'en_linea', pagadaEn: at('2026-11-22', '23:50') });
    const avisado = at('2026-11-23', '00:10');
    await entregar(saleId, 'pasarela', avisado);
    const [r] = await db.select().from(receipt);
    expect(r.issuedAt).toEqual(avisado);
    expect((r.snapshot as { fecha: string }).fecha).toBe('2026-11-22');
  });

  it('una cortesía ($0) se entrega sin recibo', async () => {
    const { saleId, lineaId } = await venta({ typeKey: '3', canal: 'caja', cortesia: true });
    expect(await entregar(saleId, 'caja')).toEqual({ entregados: 1, sinEntregar: 0, recibo: null });
    expect((await lineaDe(lineaId)).packageId).not.toBeNull();
    expect(await db.select().from(receipt)).toEqual([]);
  });

  it('en caja, la muestra ya tomada lanza el error del 2 y no deja nada', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const { saleId, lineaId } = await venta({ typeKey: 'muestra', canal: 'caja' });
    await expect(entregar(saleId, 'caja')).rejects.toThrow(MUESTRA_UNA_VEZ);
    expect(await lineaDe(lineaId)).toMatchObject({ packageId: null, deliveryIssue: null });
    expect(await db.select().from(receipt)).toEqual([]);
    expect(await db.select().from(moneyReview)).toEqual([]);
  });

  it('por la pasarela, la muestra ya tomada queda sin entregar, con su porqué y en «Por revisar»; el cobro y el recibo se quedan (B5)', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const { saleId, lineaId } = await venta({ typeKey: 'muestra', canal: 'en_linea' });
    expect(await entregar(saleId, 'pasarela')).toEqual({ entregados: 0, sinEntregar: 1, recibo: { receiptId: expect.any(String), folio: 'L-0001' } });
    expect(await lineaDe(lineaId)).toMatchObject({ packageId: null, deliveryIssue: MUESTRA_UNA_VEZ });
    expect(await db.select().from(moneyReview)).toMatchObject([{ kind: 'sin_entregar', saleLineId: lineaId, saleId, reviewedAt: null }]);
    expect(await db.select({ status: payment.status }).from(payment)).toEqual([{ status: 'pagado' }]);
  });

  it('por la pasarela, la muestra que tomó otra cuenta con su celular: sin entregar, con el texto que no nombra a nadie', async () => {
    const otra = await makeStudent(db, 'Otra');
    await db.update(student).set({ phone: '+52 998 111 5530' }).where(eq(student.id, ana));
    await db.update(student).set({ phone: '529981115530' }).where(eq(student.id, otra));
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: 'muestra' }, NOW);
    const { saleId, lineaId } = await venta({ typeKey: 'muestra', canal: 'en_linea' });
    expect((await entregar(saleId, 'pasarela')).sinEntregar).toBe(1);
    expect((await lineaDe(lineaId)).deliveryIssue).toBe(MUESTRA_YA_USADA);
  });

  it('por la pasarela se entrega aunque su cuenta esté desactivada (B5)', async () => {
    const { saleId, lineaId } = await venta({ typeKey: '12', canal: 'en_linea' });
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    expect((await entregar(saleId, 'pasarela')).entregados).toBe(1);
    expect((await lineaDe(lineaId)).packageId).not.toBeNull();
  });

  it('por la pasarela, con dos renglones: la muestra ya tomada queda sin entregar y el de 12 se entrega igual, con su recibo', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const tipos = await Promise.all(['muestra', '12'].map(async (k) => (await db.select().from(packageType).where(eq(packageType.key, k)))[0]));
    const total = tipos.reduce((s, t) => s + t.priceCents, 0);
    const saleId = randomUUID();
    await db.transaction(async (tx) => {
      await tx.insert(sale).values({
        id: saleId, studentId: ana, channel: 'en_linea', status: 'pagada', listTotalCents: total, discountCents: 0, totalCents: total, cortesia: false,
        expiresAt: new Date(NOW.getTime() + 30 * 60_000), createdAt: NOW, paidAt: NOW, termsVersion: 'prueba',
      });
      await tx.insert(saleLine).values(
        tipos.map((t, i) => ({
          saleId, position: i + 1, kind: 'paquete' as const, packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: t.isTrial,
          listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false,
        })),
      );
      await tx.insert(payment).values({ saleId, method: 'en_linea', amountCents: total, status: 'pagado', provider: 'simulado', providerRef: `ref-${saleId}`, createdAt: NOW, paidAt: NOW });
    });
    expect(await entregar(saleId, 'pasarela')).toEqual({ entregados: 1, sinEntregar: 1, recibo: { receiptId: expect.any(String), folio: 'L-0001' } });
    const lineas = await db.select().from(saleLine).where(eq(saleLine.saleId, saleId)).orderBy(saleLine.position);
    expect(lineas).toMatchObject([
      { position: 1, packageId: null, deliveryIssue: MUESTRA_UNA_VEZ },
      { position: 2, packageId: expect.any(String), deliveryIssue: null },
    ]);
    expect(await db.select().from(moneyReview)).toMatchObject([{ kind: 'sin_entregar', saleLineId: lineas[0].id, saleId }]);
    expect(await db.select().from(receipt)).toMatchObject([{ kind: 'pago', saleId, status: 'vigente' }]);
  });

  it('errores del programa: una venta que no está pagada, un regalo (3e) o una segunda entrega', async () => {
    const abierta = await venta({ typeKey: '12', canal: 'en_linea', estado: 'abierta' });
    await expect(entregar(abierta.saleId, 'pasarela')).rejects.toThrow(/no está pagada/);
    const regalo = await venta({ typeKey: '12', canal: 'caja', kind: 'regalo' });
    await expect(entregar(regalo.saleId, 'caja')).rejects.toThrow(/regalo/);
    const doce = await venta({ typeKey: '3', canal: 'caja' });
    await entregar(doce.saleId, 'caja');
    await expect(entregar(doce.saleId, 'caja')).rejects.toThrow(/ya se entregó/);
  });
});
