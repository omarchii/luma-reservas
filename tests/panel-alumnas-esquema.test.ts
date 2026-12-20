// tests/panel-alumnas-esquema.test.ts
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { booking, packageAdjustment, packageSale, packageSalePayment, studentNote } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudent, makeStudio } from './helpers/booking';

const NOW = at('2026-11-23', '10:00');

describe('tablas de Alumnas del panel', () => {
  it('las ventas del 2 quedaron congeladas con el 3a: sus tablas ya no aceptan altas (spec del dinero §16; B6)', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    // Drizzle envuelve el error ("Failed query: …"); el texto del disparador viene en `cause`.
    const congelada = { cause: { message: expect.stringMatching(/La caja cambió: vuelve a abrir «Vender paquete»\./) } };
    const id = randomUUID();
    await expect(db.insert(packageSale).values({ id, packageId: pkg, studentId: ana, totalCents: 210000, listPriceCents: 210000, createdAt: NOW })).rejects.toMatchObject(congelada);
    await expect(db.insert(packageSalePayment).values({ saleId: id, method: 'efectivo', amountCents: 210000, createdAt: NOW })).rejects.toMatchObject(congelada);
    expect(await db.select().from(packageSale)).toEqual([]);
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
