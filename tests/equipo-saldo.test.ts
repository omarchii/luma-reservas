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
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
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
const ajustarPaquete = red(saldo.ajustarPaquete);
const deshacerCambio = red(saldo.deshacerCambio);
const { QUEDAN_MAX, QUEDAN_FUERA, FECHA_NO_EXISTE, DESHACER_MINUTOS, CAMBIO_DESPUES, FILA_MOVIDA, CLASE_CANCELADA } = saldo;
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
    // «Lo último» lo enseña sin el motivo (privacidad, revisión de la tarea 7 del Inicio).
    expect(saldo.sinElMotivo((await db.select().from(auditLog))[0].summary)).toBe('Le regresó a Ana una clase');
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
  it('el último día del paquete ya cuenta como vencido (caso 3 del dinero, 2026-12-12): antes, la devuelta moría a medianoche', async () => {
    const ULTIMO = at('2026-12-23', '10:00'); // vence el 23
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'se_enfermo' }, ULTIMO)).rejects.toThrow(
      'Su paquete ya venció. Pídele a Gerencia que se la devuelva.',
    );
    const gerencia = await makeEquipo(db, 'duena');
    await expect(devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'se_enfermo' }, ULTIMO)).rejects.toMatchObject({ field: 'dias' });
    expect(await db.select().from(packageAdjustment)).toHaveLength(0);
    const r = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'se_enfermo', dias: 7 }, ULTIMO);
    expect(r).toMatchObject({ vence: '2026-12-30', quedan: 1 });
    expect((await db.select().from(packageAdjustment))[0]).toMatchObject({ classesDelta: 1, vencidasQuitadas: 11, expiresBefore: '2026-12-23', expiresAfter: '2026-12-30' });
  });
  it('la víspera de su último día sigue vigente: sin días ni el permiso del vencido', async () => {
    const VISPERA = at('2026-12-22', '10:00');
    const r = await devolverClase(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: perdida, motivo: 'se_enfermo' }, VISPERA);
    expect(r).toMatchObject({ vence: '2026-12-23', quedan: 12 });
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

describe('ajustar lo suyo', () => {
  it('Gerencia le deja 9 clases hasta el 30 dic: un movimiento por la diferencia y el porqué', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const antes = await balanceOf(db, pkg); // 11
    const r = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 9, vence: '2026-12-30', motivo: 'correccion' }, NOW);
    expect(await balanceOf(db, pkg)).toBe(9);
    expect(r).toMatchObject({ quedan: 9, vence: '2026-12-30' });
    const [m] = await db.select().from(creditMovement).where(eq(creditMovement.reason, 'ajuste'));
    expect(m).toMatchObject({ delta: 9 - antes, note: 'Corrección' });
    const movimientos = await db.select().from(creditMovement).where(eq(creditMovement.packageId, pkg));
    const [a] = await db.select().from(packageAdjustment);
    expect(a).toMatchObject({
      kind: 'ajustar', reason: 'correccion', classesDelta: 9 - antes, expiresBefore: '2026-12-23', expiresAfter: '2026-12-30', bookingId: null,
      movimientosDespues: movimientos.length, filaMovida: false, createdAt: NOW,
    });
    expect((await db.select().from(auditLog))[0].summary).toBe('Ajustó el paquete de Ana: le dejó 9 clases, hasta el 30 dic · Corrección');
    expect(saldo.sinElMotivo((await db.select().from(auditLog))[0].summary)).toBe('Ajustó el paquete de Ana: le dejó 9 clases, hasta el 30 dic');
  });
  it('el vencimiento llega, a lo más, a un año desde hoy (caso 6 de la revisión del dinero, 2026-12-12); sin tope, 9999-12-31 desbordaba', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    expect(saldo.venceTope('2026-11-26')).toBe('2027-11-26');
    for (const vence of ['9999-12-31', '2027-11-27']) {
      await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence, motivo: 'otro' }, NOW)).rejects.toMatchObject({ message: 'Lo más lejos que puede vencer es el 26 nov 2027, a un año de hoy.', field: 'vence' });
    }
    expect((await db.select().from(studentPackage).where(eq(studentPackage.id, pkg)))[0].expiresOn).toBe('2026-12-23');
    expect(await db.select().from(packageAdjustment)).toHaveLength(0);
    // Justo un año: sí.
    expect(await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2027-11-26', motivo: 'otro' }, NOW)).toMatchObject({ vence: '2027-11-26' });
  });
  it('si ya vencía más lejos que el tope, se le pueden cambiar las clases sin tocar la fecha', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await db.update(studentPackage).set({ expiresOn: '2028-06-01' }).where(eq(studentPackage.id, pkg));
    expect(await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 5, motivo: 'correccion' }, NOW)).toMatchObject({ quedan: 5, vence: '2028-06-01' });
  });
  it('sinElMotivo corta solo un motivo de la lista, al final', () => {
    for (const m of Object.values(saldo.MOTIVO_TEXTO)) expect(saldo.sinElMotivo(`Le regresó a Ana · Sol una clase · ${m}`)).toBe('Le regresó a Ana · Sol una clase');
    expect(saldo.sinElMotivo('Le regresó a Ana · Sol una clase')).toBe('Le regresó a Ana · Sol una clase');
    expect(saldo.sinElMotivo('Deshizo la clase devuelta a Ana')).toBe('Deshizo la clase devuelta a Ana');
  });
  it('solo la fecha: sin movimiento de clases', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2027-01-06', motivo: 'salud_viaje' }, NOW);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.reason, 'ajuste'))).toEqual([]);
  });
  it('no lo deja vencer antes de una clase que ya tiene con ese paquete (C6)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const c = await makeClass(db, studio, '2026-11-30', '08:00'); // dentro de los 7 días en que se abre
    await book(db, SISTEMA, { studentId: ana, classId: c }, NOW);
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-11-28', motivo: 'correccion' }, NOW)).rejects.toMatchObject({
      message: 'Tiene una clase el 30 nov con ese paquete: no puede vencer antes.', field: 'vence',
    });
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-11-30', motivo: 'correccion' }, NOW);
  });
  it('si deja sin clases al que usa y el de la fila empieza hoy, queda anotado que movió la fila (C7)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const fila = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const r = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 0, motivo: 'correccion' }, NOW);
    const [a] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.id, r.adjustmentId));
    expect(a.filaMovida).toBe(true);
    expect(r.puedeDeshacer).toBe(false);
    const [f] = await db.select().from(studentPackage).where(eq(studentPackage.id, fila));
    expect(f.startsOn).toBe('2026-11-26');
  });
  it('si acorta el vencimiento y el de la fila empieza hoy, también queda anotado que movió la fila (C7)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const fila = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const r = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-11-25', motivo: 'correccion' }, NOW);
    expect(r.puedeDeshacer).toBe(false);
    const [a] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.id, r.adjustmentId));
    expect(a).toMatchObject({ filaMovida: true, classesDelta: 0, expiresAfter: '2026-11-25' });
    const [f] = await db.select().from(studentPackage).where(eq(studentPackage.id, fila));
    expect(f.startsOn).toBe('2026-11-26');
  });
  it('un Ilimitado solo cambia su vencimiento, sin movimiento de clases', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const bea = await makeStudent(db, 'Bea');
    const ili = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, NOW);
    const antes = await db.select().from(creditMovement).where(eq(creditMovement.packageId, ili));
    const r = await ajustarPaquete(db, gerencia, { studentId: bea, packageId: ili, vence: '2027-01-15', motivo: 'salud_viaje' }, NOW);
    expect(r.vence).toBe('2027-01-15');
    expect(await db.select().from(creditMovement).where(eq(creditMovement.packageId, ili))).toEqual(antes);
    const [a] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.id, r.adjustmentId));
    expect(a).toMatchObject({ classesDelta: 0, expiresAfter: '2027-01-15', movimientosDespues: antes.length });
    expect((await db.select().from(auditLog)).map((x) => x.summary)).toContain('Ajustó el paquete de Bea: hasta el 15 ene · Salud o viaje');
  });
  it('solo Gerencia; sin cambios; antes de empezar; Ilimitado sin clases; uno en fila no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(ajustarPaquete(db, recepcion, { studentId: ana, packageId: pkg, quedan: 3, motivo: 'otro' }, NOW)).rejects.toThrow(SIN_PERMISO);
    const gerencia = await makeEquipo(db, 'duena');
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: await balanceOf(db, pkg), motivo: 'otro' }, NOW)).rejects.toThrow('No cambiaste nada.');
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-11-01', motivo: 'otro' }, NOW)).rejects.toThrow('No puede vencer antes de empezar.');
    const fila = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: fila, quedan: 1, motivo: 'otro' }, NOW)).rejects.toThrow('Ese paquete todavía espera en fila: ajusta el que está usando.');
    const bea = await makeStudent(db, 'Bea');
    const ili = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, NOW);
    await expect(ajustarPaquete(db, gerencia, { studentId: bea, packageId: ili, quedan: 3, motivo: 'otro' }, NOW)).rejects.toThrow('Su paquete es ilimitado: no lleva cuenta de clases.');
    await expect(ajustarPaquete(db, gerencia, { studentId: bea, packageId: pkg, quedan: 3, motivo: 'otro' }, NOW)).rejects.toThrow('No encontramos ese paquete.');
  });
  it('el servicio no deja un número negativo, con decimales o de más, ni una fecha que no existe (revisión en xhigh, 4)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const antes = await balanceOf(db, pkg);
    for (const quedan of [-3, 2.5, QUEDAN_MAX + 1]) {
      await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan, motivo: 'otro' }, NOW)).rejects.toMatchObject({ message: QUEDAN_FUERA, field: 'quedan' });
    }
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-02-30', motivo: 'otro' }, NOW)).rejects.toMatchObject({ message: FECHA_NO_EXISTE, field: 'vence' });
    expect(await balanceOf(db, pkg)).toBe(antes);
    expect(await db.select().from(packageAdjustment)).toEqual([]);
  });
  it('revivir un vencido pide clases y días también en el servidor (grupo F, `f-vencido`; revisión del dinero, sesión 6)', async () => {
    const LUEGO = at('2027-01-05', '10:00'); // su paquete venció el 23 dic
    const gerencia = await makeEquipo(db, 'duena');
    const antes = await balanceOf(db, pkg);
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 0, vence: '2027-01-20', motivo: 'otro' }, LUEGO)).rejects.toMatchObject({ message: 'Falta darle clases.', field: 'quedan' });
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2027-01-20', motivo: 'otro' }, LUEGO)).rejects.toMatchObject({ message: 'Falta darle clases.', field: 'quedan' });
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 4, motivo: 'otro' }, LUEGO)).rejects.toMatchObject({ message: 'Falta darle días.', field: 'vence' });
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 4, vence: '2027-01-04', motivo: 'otro' }, LUEGO)).rejects.toMatchObject({ message: 'Falta darle días.', field: 'vence' });
    expect(await balanceOf(db, pkg)).toBe(antes);
    expect(await db.select().from(packageAdjustment)).toEqual([]);
    // Con las dos (vence hoy ya vale), revive.
    const r = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 4, vence: '2027-01-05', motivo: 'otro' }, LUEGO);
    expect(r).toMatchObject({ quedan: 4, vence: '2027-01-05' });
  });
});

describe('su paquete cambió con la hoja de Ajustar abierta (caso 16 del dinero, opción A, aprobada el 2026-12-12)', () => {
  const VIO = { quedan: 11, vence: '2026-12-23' };
  const ajustes = () => db.select().from(creditMovement).where(and(eq(creditMovement.packageId, pkg), eq(creditMovement.reason, 'ajuste')));
  it('con lo mismo que vio al abrir, se guarda', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    expect(await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 12, motivo: 'correccion', vio: VIO }, NOW)).toMatchObject({ quedan: 12 });
  });
  it('reservó mientras tanto: no se guarda (nunca le regala la clase) y dice que cambió, con el campo `vio`', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await book(db, alumna(ana), { studentId: ana, classId: await makeClass(db, studio, '2026-11-28', '08:00') }, NOW);
    expect(await balanceOf(db, pkg)).toBe(10);
    // Al abrir tenía 11 y quería dejarle 12: con lo de ahora serían 2 más, no 1.
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 12, motivo: 'correccion', vio: VIO }, NOW)).rejects.toMatchObject({
      message: saldo.PAQUETE_CAMBIO_AL_AJUSTAR,
      field: 'vio',
    });
    expect(await balanceOf(db, pkg)).toBe(10);
    expect(await ajustes()).toHaveLength(0);
    expect(await db.select().from(packageAdjustment)).toHaveLength(0);
    expect(await db.select().from(auditLog)).toHaveLength(0);
    // Con lo de ahora (lo que trae la hoja al volver a leer), sí.
    expect(await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 12, motivo: 'correccion', vio: { ...VIO, quedan: 10 } }, NOW)).toMatchObject({ quedan: 12 });
    expect((await ajustes()).map((m) => m.delta)).toEqual([2]);
  });
  it('el reintento tras perder la respuesta (ya quedó como lo pide) no choca: «No cambiaste nada.», sin cambiar dos veces', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const pide = { studentId: ana, packageId: pkg, quedan: 12, vence: '2026-12-30', motivo: 'correccion' as const, vio: VIO };
    await ajustarPaquete(db, gerencia, pide, NOW);
    await expect(ajustarPaquete(db, gerencia, pide, NOW)).rejects.toThrow('No cambiaste nada.');
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await db.select().from(packageAdjustment)).toHaveLength(1);
  });
  it('otra persona le cambió la fecha: tampoco; solo cambiar la fecha también se rechaza', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2026-12-30', motivo: 'cortesia', vio: VIO }, NOW);
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2027-01-05', motivo: 'cortesia', vio: VIO }, NOW)).rejects.toMatchObject({ field: 'vio' });
    expect((await db.select().from(studentPackage).where(eq(studentPackage.id, pkg)))[0].expiresOn).toBe('2026-12-30');
  });
  it('vencido, lo que enseña la ficha es 0 (no las que no usó); el Ilimitado, null', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const LUEGO = at('2027-01-05', '10:00');
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 2, vence: '2027-01-20', motivo: 'otro', vio: VIO }, LUEGO)).rejects.toMatchObject({ field: 'vio' });
    expect(await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 2, vence: '2027-01-20', motivo: 'otro', vio: { quedan: 0, vence: '2026-12-23' } }, LUEGO)).toMatchObject({ quedan: 2 });
    const luz = await makeStudent(db, 'Luz');
    const ili = await grantPackage(db, SISTEMA, { studentId: luz, typeKey: 'ilimitado' }, DIO);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, ili));
    await expect(ajustarPaquete(db, gerencia, { studentId: luz, packageId: ili, vence: '2026-12-30', motivo: 'otro', vio: { quedan: 0, vence: p.expiresOn } }, NOW)).rejects.toMatchObject({ field: 'vio' });
    expect(await ajustarPaquete(db, gerencia, { studentId: luz, packageId: ili, vence: '2026-12-30', motivo: 'otro', vio: { quedan: null, vence: p.expiresOn } }, NOW)).toMatchObject({ vence: '2026-12-30' });
  });
});

describe('revivir un vencido con Ajustar (revisión adversaria del dinero, 2): las que no usó se cierran y el ajuste es +N desde 0', () => {
  const LUEGO = at('2027-01-05', '10:00'); // su paquete venció el 23 dic con 11 sin usar
  const sinUsar = () => db.select().from(creditMovement).where(and(eq(creditMovement.packageId, pkg), eq(creditMovement.note, 'Clases sin usar del paquete vencido')));
  it('le deja 2 y días: un −11 «Clases sin usar del paquete vencido» y luego +2; el cambio guarda +2 y las 11 quitadas (nunca −9)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    expect(await balanceOf(db, pkg)).toBe(11);
    const r = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 2, vence: '2027-01-20', motivo: 'salud_viaje' }, LUEGO);
    expect(r).toMatchObject({ quedan: 2, vence: '2027-01-20', puedeDeshacer: true });
    expect(await balanceOf(db, pkg)).toBe(2);
    expect((await sinUsar()).map((m) => m.delta)).toEqual([-11]);
    const ajustes = await db.select().from(creditMovement).where(and(eq(creditMovement.packageId, pkg), eq(creditMovement.reason, 'ajuste')));
    expect(ajustes.map((m) => [m.delta, m.note])).toEqual([[-11, 'Clases sin usar del paquete vencido'], [2, 'Salud o viaje']]);
    expect((await db.select().from(packageAdjustment))[0]).toMatchObject({ kind: 'ajustar', classesDelta: 2, vencidasQuitadas: 11, expiresBefore: '2026-12-23', expiresAfter: '2027-01-20' });
    expect((await db.select().from(auditLog)).map((x) => x.summary)).toContain('Ajustó el paquete de Ana: le dejó 2 clases, hasta el 20 ene · Salud o viaje');
    // La 5 (vence a lo más su vigencia y sus pausas) no vale cuando el equipo le da días a propósito (como al devolver).
    expect((await invariantesReservas(db, ana, LUEGO)).filter((x) => !x.startsWith('5:'))).toEqual([]);
  });
  it('le deja justo las 11: el cambio guarda +11 y la bitácora dice las clases', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 11, vence: '2027-01-20', motivo: 'otro' }, LUEGO);
    expect(await balanceOf(db, pkg)).toBe(11);
    expect((await db.select().from(packageAdjustment))[0]).toMatchObject({ classesDelta: 11, vencidasQuitadas: 11 });
    expect((await db.select().from(auditLog)).map((x) => x.summary)).toContain('Ajustó el paquete de Ana: le dejó 11 clases, hasta el 20 ene · Otro');
    expect((await invariantesReservas(db, ana, LUEGO)).filter((x) => !x.startsWith('5:'))).toEqual([]);
  });
  it('«Deshacer» lo deja todo como estaba: las 11, el vencimiento de antes; y se puede volver a revivir', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const { adjustmentId } = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 2, vence: '2027-01-20', motivo: 'otro' }, LUEGO);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId }, at('2027-01-05', '10:05'));
    expect(await balanceOf(db, pkg)).toBe(11);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2026-12-23');
    const deshechos = await db.select().from(creditMovement).where(and(eq(creditMovement.reason, 'ajuste'), eq(creditMovement.note, 'Se deshizo')));
    expect(deshechos.map((m) => m.delta).sort((x, y) => x - y)).toEqual([-2, 11]);
    expect(await invariantesReservas(db, ana, at('2027-01-05', '10:05'))).toEqual([]);
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 3, vence: '2027-01-20', motivo: 'otro' }, at('2027-01-05', '10:06'));
    expect(await balanceOf(db, pkg)).toBe(3);
  });
  it('vencido sin ninguna sin usar: no se escribe el movimiento de las sin usar', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 0, motivo: 'correccion' }, NOW); // vigente: le deja 0
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 4, vence: '2027-01-20', motivo: 'otro' }, LUEGO);
    expect(await sinUsar()).toEqual([]);
    expect((await db.select().from(packageAdjustment).where(eq(packageAdjustment.expiresAfter, '2027-01-20')))[0]).toMatchObject({ classesDelta: 4, vencidasQuitadas: 0 });
  });
});

describe('deshacer', () => {
  it('deshace una devolución con el paquete vencido: los dos movimientos contrarios, como ajuste; la fecha de antes y la marca; se puede volver a devolver', async () => {
    const LUEGO = at('2027-01-05', '10:00');
    const gerencia = await makeEquipo(db, 'duena');
    const antes = await balanceOf(db, pkg); // 11
    const { adjustmentId } = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, LUEGO);
    expect(await balanceOf(db, pkg)).toBe(1);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId }, at('2027-01-05', '10:05'));
    expect(await balanceOf(db, pkg)).toBe(antes);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2026-12-23');
    const [a] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.id, adjustmentId));
    expect(a.undoneBy).toBe(gerencia.id);
    // C9: la devolución queda una sola; lo que la deshace es «ajuste».
    expect(await db.select().from(creditMovement).where(eq(creditMovement.reason, 'devolucion'))).toHaveLength(1);
    const deshechos = await db.select().from(creditMovement).where(and(eq(creditMovement.reason, 'ajuste'), eq(creditMovement.note, 'Se deshizo')));
    expect(deshechos.map((m) => m.delta).sort((x, y) => x - y)).toEqual([-1, 11]);
    // El −1 conserva la reserva devuelta (revisión en xhigh, 1).
    expect(deshechos.find((m) => m.delta === -1)?.bookingId).toBe(perdida);
    await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, at('2027-01-05', '10:06'));
  });
  it('no después de 15 minutos, no dos veces, no sin el permiso del cambio; el último cambio se toma por orden, no por hora (B5)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const { adjustmentId } = await devolverClase(db, recepcion, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    const tarde = new Date(NOW.getTime() + (DESHACER_MINUTOS + 1) * 60_000);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, tarde)).rejects.toThrow('Ya pasó mucho tiempo para deshacerlo.');
    const gerencia = await makeEquipo(db, 'duena');
    const UN_MINUTO = new Date(NOW.getTime() + 60_000);
    const aj = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 5, motivo: 'correccion' }, UN_MINUTO);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId: aj.adjustmentId }, UN_MINUTO)).rejects.toThrow(SIN_PERMISO);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, UN_MINUTO);
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, UN_MINUTO)).rejects.toThrow('Eso ya se deshizo.');
    // La devolución vuelve a ser el último cambio sin deshacer, pero el paquete tuvo movimientos después.
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, UN_MINUTO)).rejects.toThrow(CAMBIO_DESPUES);
  });
  it('B5: dos cambios con la misma hora; se deshace el último aunque empaten', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    const aj = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 5, motivo: 'correccion' }, NOW);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, NOW);
    expect(await balanceOf(db, pkg)).toBe(12);
  });
  it('B6, caso 1: se alargó solo la fecha y ella reservó entre la fecha de antes y la nueva: no se deshace', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const T = at('2026-12-22', '10:00'); // su paquete vence el 23 dic
    const aj = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, vence: '2027-01-06', motivo: 'salud_viaje' }, T);
    const c = await makeClass(db, studio, '2026-12-26', '08:00'); // entre el vencimiento de antes y el nuevo
    await book(db, alumna(ana), { studentId: ana, classId: c }, T);
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, T)).rejects.toThrow(CAMBIO_DESPUES);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2027-01-06');
  });
  it('B6, caso 2: devolvió con el paquete vencido y ella ya reservó con esa clase: no se deshace', async () => {
    const LUEGO = at('2027-01-05', '10:00');
    const gerencia = await makeEquipo(db, 'duena');
    const { adjustmentId } = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 15 }, LUEGO);
    const c = await makeClass(db, studio, '2027-01-10', '08:00');
    await book(db, alumna(ana), { studentId: ana, classId: c }, LUEGO);
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId }, LUEGO)).rejects.toThrow(CAMBIO_DESPUES);
    expect(await balanceOf(db, pkg)).toBe(0);
  });
  it('C7: si el cambio movió la fila, no se deshace', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const aj = await ajustarPaquete(db, gerencia, { studentId: ana, packageId: pkg, quedan: 0, motivo: 'correccion' }, NOW);
    expect(aj.puedeDeshacer).toBe(false);
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: aj.adjustmentId }, NOW)).rejects.toThrow(FILA_MOVIDA);
  });
  it('revisión en xhigh, 1: devolvió y el estudio canceló la clase: ya no se deshace', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const hoy = await makeClass(db, studio, '2026-11-26', '08:00');
    const faltaHoy = (await book(db, SISTEMA, { studentId: ana, classId: hoy }, DIO)).bookingId;
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, faltaHoy));
    const { adjustmentId } = await devolverClase(db, recepcion, { studentId: ana, bookingId: faltaHoy, motivo: 'otro' }, NOW);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    const saldo = await balanceOf(db, pkg);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, NOW)).rejects.toThrow(CLASE_CANCELADA);
    expect(await balanceOf(db, pkg)).toBe(saldo);
  });
  it('revisión en xhigh, 1: deshizo la devolución y luego se canceló la clase: la clase regresa una sola vez', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const hoy = await makeClass(db, studio, '2026-11-26', '08:00');
    const faltaHoy = (await book(db, SISTEMA, { studentId: ana, classId: hoy }, DIO)).bookingId;
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, faltaHoy));
    const antes = await balanceOf(db, pkg);
    const { adjustmentId } = await devolverClase(db, recepcion, { studentId: ana, bookingId: faltaHoy, motivo: 'otro' }, NOW);
    await deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, NOW);
    await cancelClass(db, SISTEMA, { classId: hoy }, NOW);
    expect(await balanceOf(db, pkg)).toBe(antes + 1);
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });
  it('Recepción no deshace una devolución hecha con el paquete vencido: pide «Devolver con el paquete vencido» y no cambia nada', async () => {
    const LUEGO = at('2027-01-05', '10:00');
    const gerencia = await makeEquipo(db, 'duena');
    const recepcion = await makeEquipo(db, 'recepcion');
    const { adjustmentId } = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro', dias: 7 }, LUEGO);
    const movimientos = await db.select().from(creditMovement).where(eq(creditMovement.packageId, pkg));
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId }, LUEGO)).rejects.toThrow(SIN_PERMISO);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.packageId, pkg))).toEqual(movimientos);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, pkg));
    expect(p.expiresOn).toBe('2027-01-12');
    const [a] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.id, adjustmentId));
    expect(a.undoneAt).toBeNull();
  });
  it('sin devolver ni ajustar: sin permiso antes de decir si existe la alumna o el cambio', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const { adjustmentId } = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    const coach = await makeEquipo(db, 'coach');
    const bea = await makeStudent(db, 'Bea');
    for (const input of [{ studentId: ana, adjustmentId }, { studentId: bea, adjustmentId }, { studentId: 'x', adjustmentId }, { studentId: ana, adjustmentId: 'x' }]) {
      await expect(deshacerCambio(db, coach, input, NOW)).rejects.toThrow(SIN_PERMISO);
    }
  });
  it('no encuentra un cambio de otra alumna ni un id que no es', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const { adjustmentId } = await devolverClase(db, gerencia, { studentId: ana, bookingId: perdida, motivo: 'otro' }, NOW);
    const bea = await makeStudent(db, 'Bea');
    await expect(deshacerCambio(db, gerencia, { studentId: bea, adjustmentId }, NOW)).rejects.toThrow('No encontramos ese cambio.');
    await expect(deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: 'x' }, NOW)).rejects.toThrow('No encontramos ese cambio.');
  });
});
