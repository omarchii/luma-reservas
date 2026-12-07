// tests/equipo-saldo.test.ts
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, classSession, creditMovement, packageAdjustment, studentPackage } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { cancelClass } from '@/lib/booking/class-cancel';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import * as saldo from '@/lib/equipo/saldo';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { book } from '@/lib/booking/book';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de los servicios de saldo en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const devolverClase = red(saldo.devolverClase);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(3)); // la red sí atrapó mensajes

let db: Db;
let studio: Studio;
let ana: string;
let pkg: string;
let perdida: string;
let clasePerdida: string;
const DIO = at('2026-11-23', '10:00');
const NOW = at('2026-11-26', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, DIO);
  clasePerdida = await makeClass(db, studio, '2026-11-25', '08:00');
  perdida = (await book(db, SISTEMA, { studentId: ana, classId: clasePerdida }, DIO)).bookingId;
  await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, perdida));
});

describe('devolverle una clase', () => {
  it('Recepción le regresa la clase que faltó, con su motivo; queda el movimiento, el porqué y la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const antes = await balanceOf(db, pkg);
    const r = await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'se_enfermo' }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(r).toMatchObject({ quedan: antes + 1, vence: '2026-12-23', puedeDeshacer: true });
    const [m] = await db.select().from(creditMovement).where(eq(creditMovement.reason, 'devolucion'));
    expect(m).toMatchObject({ delta: 1, bookingId: perdida, actorKind: 'equipo', actorId: recepcion.id, note: 'Se enfermó' });
    const movimientos = await db.select().from(creditMovement).where(eq(creditMovement.packageId, pkg));
    const [a] = await db.select().from(packageAdjustment);
    expect(a).toMatchObject({
      id: r.adjustmentId, kind: 'devolver', reason: 'se_enfermo', classesDelta: 1, vencidasQuitadas: 0, expiresBefore: '2026-12-23', expiresAfter: '2026-12-23',
      movimientosDespues: movimientos.length, filaMovida: false, createdAt: NOW,
    });
    expect((await db.select().from(auditLog))[0].summary).toBe('Le regresó a Ana una clase · Se enfermó');
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
  it('no dos veces; no una que no se perdió; no en el Ilimitado; la coach no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW)).rejects.toThrow('Esa clase ya se le devolvió.');
    const c2 = await makeClass(db, studio, '2026-11-27', '08:00');
    const viva = (await book(db, SISTEMA, { studentId: ana, classId: c2 }, NOW)).bookingId;
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: viva, motivo: 'otro' }, NOW)).rejects.toThrow('Esa clase no se perdió: no hay nada que devolver.');
    // Ilimitado: no gasta clases, no hay qué devolver.
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, DIO);
    const deBea = (await book(db, SISTEMA, { studentId: bea, classId: clasePerdida }, DIO)).bookingId;
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, deBea));
    await expect(devolverClase(db, recepcion, { studentId: bea, bookingId: deBea, motivo: 'otro' }, NOW)).rejects.toThrow('Su paquete es ilimitado: no hay clase que devolver.');
    // Con otra alumna: esa reserva no es suya.
    await expect(devolverClase(db, recepcion, { studentId: bea, bookingId: perdida, motivo: 'otro' }, NOW)).rejects.toThrow('No encontramos esa clase.');
    await expect(devolverClase(db, await makeEquipo(db, 'coach'), { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW)).rejects.toThrow(SIN_PERMISO);
    expect(await db.select().from(packageAdjustment)).toHaveLength(1);
  });
  it('con el paquete vencido: Recepción no; Gerencia le da días desde hoy y queda exactamente con esa clase', async () => {
    const LUEGO = at('2027-01-05', '10:00');
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'error_nuestro', dias: 7 }, LUEGO)).rejects.toThrow(
      'Su paquete ya venció. Pídele a Gerencia que se la devuelva.',
    );
    const gerencia = await makeEquipo(db, 'duena');
    await expect(devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'error_nuestro' }, LUEGO)).rejects.toMatchObject({ field: 'dias' });
    expect(await balanceOf(db, pkg)).toBe(11); // 12 menos la que faltó: 11 sin usar
    const r = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'error_nuestro', dias: 15 }, LUEGO);
    expect(r.vence).toBe('2027-01-20');
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2027-01-20');
    // B4: las 11 que no usó no regresan; solo la devuelta.
    expect(await balanceOf(db, pkg)).toBe(1);
    expect(r.quedan).toBe(1);
    const [quitadas] = await db.select().from(creditMovement).where(and(eq(creditMovement.packageId, pkg), eq(creditMovement.reason, 'ajuste')));
    expect(quitadas).toMatchObject({ delta: -11, note: 'Clases sin usar del paquete vencido' });
    expect((await db.select().from(packageAdjustment))[0]).toMatchObject({ classesDelta: 1, vencidasQuitadas: 11, expiresBefore: '2026-12-23', expiresAfter: '2027-01-20' });
    expect((await db.select().from(auditLog)).map((x) => x.summary)).toContain('Le regresó a Ana una clase y 15 días · Error nuestro');
    // La 5 (vence a lo más su vigencia y sus pausas) no vale cuando el equipo le da días a propósito.
    expect((await invariantesReservas(db, ana, LUEGO)).filter((x) => !x.startsWith('5:'))).toEqual([]);
  });
  it('con el paquete vigente no se dan días', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await expect(devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, NOW)).rejects.toThrow('Su paquete sigue vigente: no hace falta darle días.');
    expect(await db.select().from(packageAdjustment).where(and(eq(packageAdjustment.studentId, ana)))).toEqual([]);
  });
  it('C8: ya devuelta, corregir la lista no la pasa a «tomada»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await db.update(classSession).set({ closedAt: at('2026-11-25', '09:00') }).where(eq(classSession.id, clasePerdida));
    await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'se_enfermo' }, NOW);
    await expect(markAttendance(db, { kind: 'equipo', id: recepcion.id }, { bookingId: perdida, mark: 'llego' }, NOW)).rejects.toThrow('Esa clase ya se le devolvió.');
    const [b] = await db.select().from(booking).where(eq(booking.id, perdida));
    expect(b.status).toBe('falta');
  });
  it('sin devolución, corregir la lista sí la pasa a «tomada»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await db.update(classSession).set({ closedAt: at('2026-11-25', '09:00') }).where(eq(classSession.id, clasePerdida));
    await markAttendance(db, { kind: 'equipo', id: recepcion.id }, { bookingId: perdida, mark: 'llego' }, NOW);
    const [b] = await db.select().from(booking).where(eq(booking.id, perdida));
    expect(b.status).toBe('tomada');
  });
});

describe('devolver y luego cancelar la clase (revisión en xhigh, 1)', () => {
  // Una clase de hoy que ya terminó: el estudio todavía la puede cancelar (hasta que acaba el día).
  let hoy: string;
  let faltaHoy: string;
  beforeEach(async () => {
    hoy = await makeClass(db, studio, '2026-11-26', '08:00');
    faltaHoy = (await book(db, SISTEMA, { studentId: ana, classId: hoy }, DIO)).bookingId;
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, faltaHoy));
  });
  it('devolver y luego cancelar la clase: saldo sin doble +1', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const antes = await balanceOf(db, pkg); // 10: perdió dos
    await devolverClase(db, recepcion, { studentId: ana, bookingId: faltaHoy, motivo: 'se_enfermo' }, NOW);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(await db.select().from(creditMovement).where(and(eq(creditMovement.bookingId, faltaHoy), eq(creditMovement.reason, 'clase_cancelada')))).toEqual([]);
    const [b] = await db.select().from(booking).where(eq(booking.id, faltaHoy));
    expect(b.status).toBe('cancelada');
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
  it('lo mismo con una que canceló tarde', async () => {
    await db.update(booking).set({ status: 'cancelada_tarde' }).where(eq(booking.id, faltaHoy));
    const recepcion = await makeEquipo(db, 'recepcion');
    const antes = await balanceOf(db, pkg);
    await devolverClase(db, recepcion, { studentId: ana, bookingId: faltaHoy, motivo: 'otro' }, NOW);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
  it('sin devolución, cancelar la clase le regresa la que faltó como siempre', async () => {
    const antes = await balanceOf(db, pkg);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
  it('la invariante 3 sí ve un +1 doble', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await devolverClase(db, recepcion, { studentId: ana, bookingId: faltaHoy, motivo: 'otro' }, NOW);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    await db.insert(creditMovement).values({ packageId: pkg, studentId: ana, delta: 1, reason: 'clase_cancelada', bookingId: faltaHoy, actorKind: 'sistema' });
    expect((await invariantesReservas(db, ana, NOW)).some((x) => x.startsWith('3:'))).toBe(true);
  });
});
