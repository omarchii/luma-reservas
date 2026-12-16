// tests/booking-llegada.test.ts
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { studentNotification, studentPackage } from '@/db/schema';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { assertBookable, bookTx } from '@/lib/booking/book';
import { grantPackageTx } from '@/lib/booking/packages';
import { inBookingTx, lockClass } from '@/lib/booking/core';
import { createTestDb } from './helpers/db';
import { at, makeClass, makeStudent, makeStudio, SISTEMA } from './helpers/booking';

const cls = { status: 'programada', startsAt: at('2026-11-25', '08:00'), durationMinutes: 50, closedAt: null, abiertaSolaAt: null };
// La regla de arranque cierra la reserva al empezar (`cierraMinutos: 0`); con 10, a las 7:58 ya está cerrada para la alumna.
const CIERRA_10 = { ...DEFAULT_BOOKING_RULES, cierraMinutos: 10 };
// Sin días abiertos antes: la clase es de hoy.
const NINGUNO: ReadonlySet<string> = new Set();

describe('la ventana de «Llegó sin reserva»', () => {
  it('sin llegada, a las 7:58 ya está cerrada; con llegada se puede hasta que termina la clase', () => {
    expect(() => assertBookable(cls, at('2026-11-25', '07:58'), CIERRA_10, NINGUNO)).toThrow('Ya no se puede reservar esta clase.');
    expect(() => assertBookable(cls, at('2026-11-25', '07:58'), CIERRA_10, NINGUNO, { llegada: true })).not.toThrow();
    expect(() => assertBookable(cls, at('2026-11-25', '08:30'), DEFAULT_BOOKING_RULES, NINGUNO, { llegada: true })).not.toThrow();
    expect(() => assertBookable(cls, at('2026-11-25', '08:50'), DEFAULT_BOOKING_RULES, NINGUNO, { llegada: true })).toThrow('Esta clase ya terminó.');
    expect(() => assertBookable({ ...cls, status: 'cancelada' }, at('2026-11-25', '07:58'), DEFAULT_BOOKING_RULES, NINGUNO, { llegada: true })).toThrow('El estudio canceló esta clase.');
  });
  it('una clase que el reloj ya cerró no recibe a nadie, aunque falten minutos (C1)', () => {
    expect(() => assertBookable({ ...cls, closedAt: at('2026-11-25', '08:20') }, at('2026-11-25', '08:30'), DEFAULT_BOOKING_RULES, NINGUNO, { llegada: true })).toThrow('Esta clase ya terminó.');
  });
});

describe('grantPackageTx y bookTx en una sola transacción', () => {
  it('si la reserva falla, el paquete tampoco queda', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const ana = await makeStudent(db, 'Ana');
    const NOW = at('2026-11-25', '09:00'); // la clase ya terminó
    await expect(
      inBookingTx(db, async (tx) => {
        await lockClass(tx, c);
        await grantPackageTx(tx, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
        return bookTx(tx, SISTEMA, { studentId: ana, classId: c }, NOW, { llegada: true });
      }),
    ).rejects.toThrow('Esta clase ya terminó.');
    expect(await db.select().from(studentPackage)).toEqual([]);
  });

  it('con `avisar: false` no se encola ningún aviso (ni «reserva hecha» ni «pocas clases»); sin la opción, sí', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const ana = await makeStudent(db, 'Ana');
    const bea = await makeStudent(db, 'Bea');
    const NOW = at('2026-11-25', '08:20');
    for (const [id, avisar] of [[ana, false], [bea, undefined]] as const) {
      await inBookingTx(db, async (tx) => {
        await lockClass(tx, c);
        // 3 clases: al reservar le quedan 2, lo que con la regla de arranque dispararía «pocas clases».
        await grantPackageTx(tx, SISTEMA, { studentId: id, typeKey: '3' }, NOW);
        return bookTx(tx, SISTEMA, { studentId: id, classId: c }, NOW, { llegada: true, avisar });
      });
    }
    const avisos = async (id: string) =>
      (await db.select({ kind: studentNotification.kind }).from(studentNotification).where(eq(studentNotification.studentId, id))).map((n) => n.kind).sort();
    // Quien llegó sin reserva no recibe ninguno de los dos; con el aviso encendido llegan los dos.
    expect(await avisos(ana)).toEqual([]);
    expect(await avisos(bea)).toEqual(['pocas_clases', 'reserva_hecha']);
  });
});
