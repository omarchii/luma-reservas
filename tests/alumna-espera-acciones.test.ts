import { and, eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking } from '@/db/schema';
import { cancelBooking } from '@/lib/booking/cancel';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import { SISTEMA, alumna, fillClass, makeClass, makeStudent, makeStudio, type Filled } from './helpers/booking';
import { createTestDb } from './helpers/db';

const state = vi.hoisted(() => ({ alumna: null as null | { id: string; profileComplete: boolean }, refresh: 0 }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', async (original) => ({
  ...(await original<typeof import('next/cache')>()),
  refresh: () => {
    state.refresh++;
  },
}));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna }));

const g = globalThis as unknown as { __lumaDb?: Db };
const acciones = await import('@/app/alumna/_acciones/espera');

let db: Db;
let sofia: string;
let pkg: string;
let cls: string;
let llena: Filled[];

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  const studio = await makeStudio(db);
  const now = new Date();
  cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
  llena = await fillClass(db, cls, now);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
  state.alumna = { id: sofia, profileComplete: true };
  state.refresh = 0;
});
afterAll(() => {
  g.__lumaDb = undefined;
});

const liberar = () => cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, new Date());
const anotada = async () => {
  const r = await acciones.anotarmeAction({ classId: cls });
  if (!r.ok) throw new Error(r.message);
  if (r.data.kind !== 'anotada') throw new Error('La clase tenía lugar');
  return r.data.entryId;
};

describe('las acciones de la lista de espera', () => {
  it('anotarse no cuesta y vuelve a pintar; sin clase elegida, en español y sin volver a pintar', async () => {
    await anotada();
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(state.refresh).toBe(1);
    expect(await acciones.anotarmeAction({})).toMatchObject({ ok: false, message: 'Elige una clase.' });
    expect(state.refresh).toBe(1);
  });

  it('tomar el lugar: hecha, descuenta una vez aunque toque dos veces, y vuelve a pintar', async () => {
    const entryId = await anotada();
    await liberar();
    const a = await acciones.tomarLugarAction({ entryId });
    const b = await acciones.tomarLugarAction({ entryId });
    expect(a).toEqual({ ok: true, data: { kind: 'hecha', classId: cls, reformerNumber: llena[0].reformerNumber } });
    expect(b).toEqual(a);
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(booking).where(and(eq(booking.classId, cls), eq(booking.studentId, sofia)))).toHaveLength(1);
    expect(state.refresh).toBe(3);
  });

  it('salir dos veces no es error; después de tomar el lugar, se lo dice', async () => {
    const entryId = await anotada();
    expect(await acciones.salirDeListaAction({ entryId })).toEqual({ ok: true, data: { kind: 'fuera' } });
    expect(await acciones.salirDeListaAction({ entryId })).toEqual({ ok: true, data: { kind: 'fuera' } });
    const otra = await anotada();
    await liberar();
    await acciones.tomarLugarAction({ entryId: otra });
    expect(await acciones.salirDeListaAction({ entryId: otra })).toEqual({ ok: true, data: { kind: 'ya_tomado', classId: cls, reformerNumber: llena[0].reformerNumber } });
  });

  it('la fila de otra alumna no existe para ella; sin sesión, a entrar', async () => {
    const entryId = await anotada();
    await liberar();
    state.alumna = { id: await makeStudent(db, 'Mariana'), profileComplete: true };
    expect(await acciones.tomarLugarAction({ entryId })).toMatchObject({ ok: false, message: 'Ya no estás en esa lista.' });
    state.alumna = null;
    expect(await acciones.tomarLugarAction({ entryId })).toMatchObject({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
    expect(await balanceOf(db, pkg)).toBe(12);
  });
});
