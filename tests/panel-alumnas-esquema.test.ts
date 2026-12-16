// tests/panel-alumnas-esquema.test.ts
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { booking, cortesiaVista, packageAdjustment, packageSale, packageSalePayment, studentNote, user } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudent, makeStudio } from './helpers/booking';

const NOW = at('2026-11-23', '10:00');

describe('tablas de Alumnas del panel', () => {
  it('una venta por paquete, con el id que manda la pantalla; cortesía si y solo si el total es $0', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const venta = { id: randomUUID(), packageId: pkg, studentId: ana, totalCents: 210000, listPriceCents: 210000, createdAt: NOW };
    await db.insert(packageSale).values(venta);
    // El mismo paquete no se vende dos veces, ni se repite el id de una venta.
    await expect(db.insert(packageSale).values({ ...venta, id: randomUUID() })).rejects.toThrow();
    const otro = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    await expect(db.insert(packageSale).values({ ...venta, packageId: otro })).rejects.toThrow();
    const nueva = { id: randomUUID(), packageId: otro, studentId: ana, listPriceCents: 60000, createdAt: NOW };
    await expect(db.insert(packageSale).values({ ...nueva, totalCents: -1 })).rejects.toThrow();
    await expect(db.insert(packageSale).values({ ...nueva, totalCents: 0 })).rejects.toThrow(); // $0 sin ser cortesía
    await expect(db.insert(packageSale).values({ ...nueva, totalCents: 60000, cortesia: true })).rejects.toThrow(); // cortesía con monto
    await expect(db.insert(packageSale).values({ ...nueva, totalCents: 0, listPriceCents: -1, cortesia: true })).rejects.toThrow();
    await db.insert(packageSale).values({ ...nueva, totalCents: 0, cortesia: true });
  });

  it('borrar a quien vendió no choca con el disparador: `sold_by` no es llave foránea (como `credit_movement.actor_id`)', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana');
    const vendedora = await makeMember(db, { role: 'recepcion' });
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const id = randomUUID();
    await db.insert(packageSale).values({ id, packageId: pkg, studentId: ana, totalCents: 210000, listPriceCents: 210000, soldBy: vendedora.id, createdAt: NOW });
    await db.delete(user).where(eq(user.id, vendedora.id));
    expect((await db.select().from(packageSale).where(eq(packageSale.id, id)))[0].soldBy).toBe(vendedora.id);
  });

  it('los pagos: forma conocida, monto positivo, una línea por forma; ventas y pagos no se editan ni se borran', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const saleId = randomUUID();
    await db.insert(packageSale).values({ id: saleId, packageId: pkg, studentId: ana, totalCents: 210000, listPriceCents: 210000, createdAt: NOW });
    await db.insert(packageSalePayment).values([
      { saleId, method: 'efectivo', amountCents: 100000, createdAt: NOW },
      { saleId, method: 'tarjeta', amountCents: 110000, createdAt: NOW },
    ]);
    await expect(db.insert(packageSalePayment).values({ saleId, method: 'efectivo', amountCents: 1, createdAt: NOW })).rejects.toThrow();
    await expect(db.insert(packageSalePayment).values({ saleId, method: 'cheque' as never, amountCents: 1, createdAt: NOW })).rejects.toThrow();
    await expect(db.insert(packageSalePayment).values({ saleId, method: 'transferencia', amountCents: 0, createdAt: NOW })).rejects.toThrow();
    // Drizzle envuelve el error ("Failed query: …"); el texto del disparador viene en `cause`.
    const blocked = { cause: { message: expect.stringMatching(/no se editan ni se borran/) } };
    await expect(db.update(packageSale).set({ totalCents: 1 }).where(eq(packageSale.id, saleId))).rejects.toMatchObject(blocked);
    await expect(db.update(packageSalePayment).set({ amountCents: 1 }).where(eq(packageSalePayment.saleId, saleId))).rejects.toMatchObject(blocked);
    await expect(db.delete(packageSalePayment).where(eq(packageSalePayment.saleId, saleId))).rejects.toMatchObject(blocked);
    // Una venta sin pagos (cortesía): su DELETE no choca con la llave de los pagos, solo con el disparador.
    const regalo = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const cortesiaId = randomUUID();
    await db.insert(packageSale).values({ id: cortesiaId, packageId: regalo, studentId: ana, totalCents: 0, listPriceCents: 60000, cortesia: true, createdAt: NOW });
    await expect(db.delete(packageSale).where(eq(packageSale.id, cortesiaId))).rejects.toMatchObject(blocked);
    // 0028 («Preguntas», 1): la cortesía vista va en su tabla, también solo de agregar, y solo con una cortesía de su alumna.
    await db.insert(cortesiaVista).values({ saleId: cortesiaId, studentId: ana, seenAt: NOW });
    await expect(db.insert(cortesiaVista).values({ saleId, studentId: ana, seenAt: NOW })).rejects.toMatchObject({ cause: { message: expect.stringMatching(/Solo se marca vista una cortesía/) } });
    await expect(db.update(cortesiaVista).set({ seenAt: NOW }).where(eq(cortesiaVista.saleId, cortesiaId))).rejects.toMatchObject(blocked);
    await expect(db.delete(cortesiaVista).where(eq(cortesiaVista.saleId, cortesiaId))).rejects.toMatchObject(blocked);
    expect(await db.select().from(cortesiaVista)).toHaveLength(1);
    expect(await db.select().from(packageSale)).toHaveLength(2);
    expect(await db.select().from(packageSalePayment)).toHaveLength(2);
  });

  it('una sola devolución en pie por reserva; deshecha, se puede devolver otra vez; el orden siempre crece', async () => {
    const db = await createTestDb();
    await syncCatalog(db); // `makeMember` reparte permisos: el catálogo tiene que estar (llave foránea a `permission`).
    const studio = await makeStudio(db);
    const cls = await makeClass(db, studio, '2026-11-25', '08:00');
    const [f] = await fillClass(db, cls, NOW);
    const gerencia = await makeMember(db, { role: 'duena' });
    const [{ p: packageId }] = await db.select({ p: booking.packageId }).from(booking).where(eq(booking.id, f.bookingId));
    const fila = {
      studentId: f.studentId, packageId, kind: 'devolver' as const, bookingId: f.bookingId, reason: 'se_enfermo' as const, classesDelta: 1,
      expiresBefore: '2026-12-23', expiresAfter: '2026-12-23', movimientosDespues: 3, createdBy: gerencia.id, createdAt: NOW,
    };
    const [a] = await db.insert(packageAdjustment).values(fila).returning();
    await expect(db.insert(packageAdjustment).values(fila)).rejects.toThrow();
    await db.update(packageAdjustment).set({ undoneAt: NOW, undoneBy: gerencia.id }).where(eq(packageAdjustment.id, a.id));
    const [b] = await db.insert(packageAdjustment).values(fila).returning();
    expect(b.orden).toBeGreaterThan(a.orden);
    expect(b).toMatchObject({ vencidasQuitadas: 0, filaMovida: false });
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'otra' as never })).rejects.toThrow();
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'ajustar', reason: 'porque si' as never })).rejects.toThrow();
    // Devolver va siempre con su reserva; ajustar, nunca.
    const sinCuadrar = { cause: { message: expect.stringMatching(/package_adjustment_booking_check/) } };
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null })).rejects.toMatchObject(sinCuadrar);
    await expect(db.insert(packageAdjustment).values({ ...fila, kind: 'ajustar', reason: 'correccion' })).rejects.toMatchObject(sinCuadrar);
    // Quitar las que no usó: al devolver con el paquete vencido y, desde la 0025, al revivir uno vencido con Ajustar; nunca negativo.
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'ajustar', reason: 'correccion', vencidasQuitadas: -1 })).rejects.toThrow();
    await db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'ajustar', reason: 'correccion', vencidasQuitadas: 3 });
    await expect(db.insert(packageAdjustment).values({ ...fila, bookingId: null, kind: 'ajustar', reason: 'correccion', movimientosDespues: -1 })).rejects.toThrow();
  });

  it('una nota por alumna, de 1 a 280 letras', async () => {
    const db = await createTestDb();
    const ana = await makeStudent(db, 'Ana');
    const bea = await makeStudent(db, 'Bea');
    await db.insert(studentNote).values({ studentId: ana, text: 'Prefiere el reformer 3' });
    await expect(db.insert(studentNote).values({ studentId: ana, text: 'otra' })).rejects.toThrow();
    await expect(db.insert(studentNote).values({ studentId: bea, text: '' })).rejects.toThrow();
    await expect(db.insert(studentNote).values({ studentId: bea, text: 'a'.repeat(281) })).rejects.toThrow();
    await db.insert(studentNote).values({ studentId: bea, text: 'a'.repeat(280) });
  });
});
