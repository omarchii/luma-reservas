import { and, eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking } from '@/db/schema';
import { cancelBooking } from '@/lib/booking/cancel';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { SESSION_CLOSED } from '@/lib/messages';
import { SISTEMA, alumna, fillClass, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * Reservar y tomar su lugar desde el resultado de la compra: lo mismo que las del horario y la lista de espera, sin volver a
 * pintar la página (la Reserva hecha saldría en `/compra/<id>` justo antes de irse a `/clase/<id>/hecha`).
 */
const state = vi.hoisted(() => ({ alumna: null as null | { id: string; profileComplete: boolean }, refresh: 0 }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', async (original) => ({ ...(await original<typeof import('next/cache')>()), refresh: () => void state.refresh++ }));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna }));

const g = globalThis as unknown as { __lumaDb?: Db };
const acciones = await import('@/app/alumna/_acciones/compra-resultado');

let db: Db;
let ana: string;
let classId: string;
let now: Date;
beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  const studio = await makeStudio(db);
  now = new Date();
  classId = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
  ana = await makeStudent(db, 'Ana');
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, now);
  state.alumna = { id: ana, profileComplete: true };
  state.refresh = 0;
});
afterAll(() => {
  g.__lumaDb = undefined;
});
const suya = () => db.select().from(booking).where(and(eq(booking.classId, classId), eq(booking.studentId, ana), eq(booking.status, 'reservada')));

describe('reservar y tomar su lugar desde la compra', () => {
  it('sin sesión, o sin sus datos completos: lo mismo que las demás acciones, y no reserva', async () => {
    state.alumna = null;
    expect(await acciones.reservarDeCompraAccion({ classId })).toEqual({ ok: false, message: SESSION_CLOSED });
    expect(await acciones.tomarLugarDeCompraAccion({ entryId: classId })).toEqual({ ok: false, message: SESSION_CLOSED });
    state.alumna = { id: ana, profileComplete: false };
    expect(await acciones.reservarDeCompraAccion({ classId })).toMatchObject({ ok: false });
    expect(await suya()).toHaveLength(0);
  });

  it('reservar: siempre la de la sesión, aunque el navegador mande otra, y sin volver a pintar', async () => {
    const bea = await makeStudent(db, 'Bea');
    expect(await acciones.reservarDeCompraAccion({ classId, studentId: bea })).toMatchObject({ ok: true, data: { kind: 'hecha', classId } });
    expect(await suya()).toHaveLength(1);
    expect(state.refresh).toBe(0);
  });

  it('tomar su lugar: hecha, sin volver a pintar; la fila de otra, no', async () => {
    const llena = await fillClass(db, classId, now);
    const { entryId } = await joinWaitlist(db, alumna(ana), { studentId: ana, classId }, now);
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, now);
    const bea = await makeStudent(db, 'Bea');
    state.alumna = { id: bea, profileComplete: true };
    expect(await acciones.tomarLugarDeCompraAccion({ entryId })).toMatchObject({ ok: false });
    state.alumna = { id: ana, profileComplete: true };
    expect(await acciones.tomarLugarDeCompraAccion({ entryId })).toMatchObject({ ok: true, data: { kind: 'hecha', classId } });
    expect(await suya()).toHaveLength(1);
    expect(state.refresh).toBe(0);
  });
});
