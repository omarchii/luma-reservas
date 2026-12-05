import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement, freezeRequest, packageType, setting, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadClase } from '@/lib/alumna/clase';
import { anotarme, loadEspera } from '@/lib/alumna/espera';
import { loadCongelar, loadPausas, quitarPausa } from '@/lib/alumna/congelar';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { reservar as reservarEnLaApp } from '@/lib/alumna/reservar';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { runBookingTick, sendExpiryNotices } from '@/lib/booking/clock';
import { NoCreditError, balanceOf } from '@/lib/booking/core';
import { filaFechas, liftPreview, spanDays, type PackageView } from '@/lib/booking/decide';
import { liftFreeze, requestFreeze, resolveFreeze, withdrawFreeze, type FreezeReason } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { addDays } from '@/lib/booking/time';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { invariantesReservas } from './helpers/invariantes-reservas';

/*
 * Casos para romper la fila de paquetes, la pausa y cambiar de clase (2d, tareas 18 a 25).
 * Un caso que pasa es un `it`; el que enseña un error va con `it.fails` y un comentario «ROMPE»; lo que la spec no
 * deja claro va con `it.todo` y un comentario «DUDA».
 * Los paquetes de prueba duran 30 días: el que se da el lunes 23 de noviembre vence el 23 de diciembre.
 */

let db: Db;
let studio: Studio;
let sofia: string;
const NOW = at('2026-11-23', '10:00');
const NO_EN_CURSO = 'Esa pausa ya no está en curso.';
const NO_EN_REVISION = 'Esa solicitud ya no está en revisión.';
const YA_USASTE = 'Ya usaste la pausa de este paquete.';

const clases = new Map<string, string>();
/** La clase de ese día y hora (una sola por hora: el salón es uno). */
async function clase(date: string, time = '07:00'): Promise<string> {
  const key = `${date} ${time}`;
  let id = clases.get(key);
  if (!id) {
    id = await makeClass(db, studio, date, time);
    clases.set(key, id);
  }
  return id;
}
const dar = (typeKey: string, now = NOW, who = sofia) => grantPackage(db, SISTEMA, { studentId: who, typeKey }, now);
const reservar = async (date: string, now = NOW, time = '07:00', who = sofia) => book(db, alumna(who), { studentId: who, classId: await clase(date, time) }, now);
const cancelar = (bookingId: string, now = NOW, expected?: 'a_tiempo' | 'tarde', who = sofia) => cancelBooking(db, alumna(who), { studentId: who, bookingId, expected }, now);
const cambiar = async (bookingId: string, date: string, now = NOW, time = '07:00') => moveBooking(db, alumna(sofia), { studentId: sofia, bookingId, toClassId: await clase(date, time) }, now);
const pedir = (packageId: string, fromDate: string, toDate: string, now = NOW, extra: { reason?: FreezeReason; reasonNote?: string; who?: string } = {}) =>
  requestFreeze(db, alumna(extra.who ?? sofia), { studentId: extra.who ?? sofia, packageId, fromDate, toDate, reason: extra.reason ?? 'viaje', reasonNote: extra.reasonNote }, now);
const resolver = (requestId: string, accept: boolean, now = NOW) => resolveFreeze(db, SISTEMA, { requestId, accept }, now);
const quitar = (requestId: string, now = NOW, expectedExpiry?: string, who = sofia) => liftFreeze(db, alumna(who), { studentId: who, requestId, expectedExpiry }, now);
/** Pide y acepta una pausa en un paso. */
async function pausar(packageId: string, from: string, to: string, now = NOW, who = sofia): Promise<string> {
  const r = await pedir(packageId, from, to, now, { who });
  await resolver(r.requestId, true, now);
  return r.requestId;
}
const paquete = async (id: string) => {
  const [p] = await db.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn, followsId: studentPackage.followsId }).from(studentPackage).where(eq(studentPackage.id, id));
  return { ...p, saldo: await balanceOf(db, id) };
};
const pausa = async (id: string) => (await db.select().from(freezeRequest).where(eq(freezeRequest.id, id)))[0];
const estado = async (bookingId: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, bookingId)))[0].s;
const movimientos = async (packageId: string) =>
  (await db.select({ r: creditMovement.reason, d: creditMovement.delta }).from(creditMovement).where(eq(creditMovement.packageId, packageId))).map((m) => `${m.r} ${m.d}`).sort();
const avisos = async (who = sofia) => (await db.select({ k: studentNotification.dedupeKey }).from(studentNotification).where(eq(studentNotification.studentId, who))).map((n) => n.k);
const venceSiQuita = async (packageId: string, now: Date, who = sofia) => {
  const p = (await loadPausas(db, who, now)).get(packageId);
  return p?.estado === 'pausa' ? p.venceSiQuita : null;
};
const reglas = (cambios: Partial<typeof DEFAULT_BOOKING_RULES>) => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ...cambios } });
/** Lo que tiene que valer siempre (ver `invariantesReservas`). */
const todoCuadra = async (now: Date, who = sofia) => expect(await invariantesReservas(db, who, now)).toEqual([]);

beforeEach(async () => {
  clases.clear();
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
});

describe('la fila de paquetes (regla 1)', () => {
  it('tres en cadena: al acabarse las clases del primero empieza el segundo ese día, y al acabarse las de ese, el tercero', async () => {
    const a = await dar('3');
    const b = await dar('3');
    const c = await dar('12');
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23', followsId: a });
    expect(await paquete(c)).toMatchObject({ startsOn: '2027-01-24', expiresOn: '2027-02-23', followsId: b });

    const deA = [await reservar('2026-11-24'), await reservar('2026-11-25'), await reservar('2026-11-26')];
    expect(deA.map((r) => r.packageId)).toEqual([a, a, a]);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23', saldo: 3 });
    // El tercero sigue esperando: va detrás del segundo, que ahora vence el 23 de diciembre.
    expect(await paquete(c)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23', saldo: 12 });
    await todoCuadra(NOW);

    const deB = [await reservar('2026-11-27'), await reservar('2026-11-28'), await reservar('2026-11-29')];
    expect(deB.map((r) => r.packageId)).toEqual([b, b, b]);
    expect(await paquete(c)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23', saldo: 12 });
    expect((await reservar('2026-11-30')).packageId).toBe(c);

    // Le regresa una clase al primero: los que ya empezaron no se mueven.
    await cancelar(deA[0].bookingId);
    expect(await paquete(a)).toMatchObject({ saldo: 1, expiresOn: '2026-12-23' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23', saldo: 0 });
    expect(await paquete(c)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23', saldo: 11 });
    await todoCuadra(NOW);
  });

  it('con el de adelante ya sin clases, el nuevo empieza hoy sin esperar a nadie, y el siguiente espera a ese', async () => {
    const a = await dar('3');
    for (const d of ['2026-11-24', '2026-11-25', '2026-11-26']) await reservar(d);
    const el27 = at('2026-11-27', '10:00');
    const b = await dar('12', el27);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-27', expiresOn: '2026-12-27', followsId: null });
    const c = await dar('3', el27);
    expect(await paquete(c)).toMatchObject({ startsOn: '2026-12-28', expiresOn: '2027-01-27', followsId: b });
    expect(await paquete(a)).toMatchObject({ saldo: 0, expiresOn: '2026-12-23' });
    await todoCuadra(el27);
  });

  it('con el de adelante vencido (aunque le queden clases), el nuevo empieza hoy; el último día de ese, todavía lo espera', async () => {
    const a = await dar('12');
    const b = await dar('3', at('2026-12-23', '10:00'));
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23', followsId: a });

    const otra = await makeStudent(db, 'Otra');
    await dar('12', NOW, otra);
    const el24 = at('2026-12-24', '10:00');
    const b2 = await dar('3', el24, otra);
    expect(await paquete(b2)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23', followsId: null });
    await todoCuadra(el24);
    await todoCuadra(el24, otra);
  });

  it('con un Ilimitado adelante, el de clases espera a que venza: una segunda clase el mismo día no sale del de la fila', async () => {
    const i = await dar('ilimitado');
    const b = await dar('12');
    expect((await reservar('2026-11-24')).packageId).toBe(i);
    await expect(reservar('2026-11-24', NOW, '08:00')).rejects.toBeInstanceOf(NoCreditError);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23', saldo: 12 });

    const el20 = at('2026-12-20', '10:00');
    expect((await reservar('2026-12-23', el20)).packageId).toBe(i);
    expect((await reservar('2026-12-24', el20)).packageId).toBe(b);
    await expect(reservar('2026-12-23', el20, '08:00')).rejects.toBeInstanceOf(NoCreditError);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23', saldo: 11 });
    await todoCuadra(el20);
  });

  it('con uno de clases adelante y el Ilimitado en fila: al acabarse las clases el Ilimitado empieza hoy, y la clase que regresa sirve para una segunda ese día', async () => {
    const a = await dar('3');
    const i = await dar('ilimitado');
    const el25 = at('2026-11-25', '10:00');
    const deA = [await reservar('2026-11-26', el25), await reservar('2026-11-27', el25), await reservar('2026-11-28', el25)];
    expect(await paquete(i)).toMatchObject({ startsOn: '2026-11-25', expiresOn: '2026-12-25' });
    expect((await reservar('2026-11-30', el25)).packageId).toBe(i);
    await expect(reservar('2026-11-30', el25, '08:00')).rejects.toBeInstanceOf(NoCreditError);

    await cancelar(deA[2].bookingId, el25);
    expect(await paquete(a)).toMatchObject({ saldo: 1 });
    // El día del Ilimitado ya está usado: la segunda sale del paquete de clases.
    expect((await reservar('2026-11-30', el25, '08:00')).packageId).toBe(a);
    expect(await paquete(a)).toMatchObject({ saldo: 0 });
    expect(await paquete(i)).toMatchObject({ startsOn: '2026-11-25', expiresOn: '2026-12-25' });
    await todoCuadra(el25);
  });

  it('dar un paquete con la pausa en revisión: si no se acepta, el de la fila no se mueve; si se acepta, se recorre con el vencimiento', async () => {
    const a = await dar('12');
    const r1 = await pedir(a, '2026-12-01', '2026-12-10');
    const b = await dar('3');
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23', followsId: a });
    await resolver(r1.requestId, false);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23' });

    const r2 = await pedir(a, '2026-12-01', '2026-12-10');
    await resolver(r2.requestId, true);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2027-01-02' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2027-01-03', expiresOn: '2027-02-02' });
    await todoCuadra(NOW);

    // La quita entera antes de que empiece: los dos regresan a donde estaban.
    expect(await quitar(r2.requestId, at('2026-11-25', '10:00'))).toEqual({ ok: true, newExpiry: '2026-12-23' });
    expect(await pausa(r2.requestId)).toMatchObject({ status: 'quitada' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23' });
    await todoCuadra(at('2026-11-25', '10:00'));
  });

  it('dar un paquete con la pausa ya empezada: espera al vencimiento recorrido; al quitarla a medias, se adelanta los días que no usó', async () => {
    const a = await dar('12');
    const p = await pausar(a, '2026-12-01', '2026-12-10');
    const el4 = at('2026-12-04', '10:00');
    const b = await dar('3', el4);
    expect(await paquete(b)).toMatchObject({ startsOn: '2027-01-03', expiresOn: '2027-02-02', followsId: a });
    // Del 4 al 10 son 7 días que no usó: del 2 de enero regresa al 26 de diciembre.
    expect(await quitar(p, el4)).toEqual({ ok: true, newExpiry: '2026-12-26' });
    expect(await pausa(p)).toMatchObject({ status: 'aceptada', fromDate: '2026-12-01', toDate: '2026-12-03' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26' });
    await todoCuadra(el4);
  });

  it('cancelar a tiempo regresa la clase al primero cuando el de la fila ya empezó: nada se mueve, y al volver a reservar sale del primero', async () => {
    const a = await dar('3');
    const b = await dar('12');
    const el25 = at('2026-11-25', '10:00');
    const deA = [await reservar('2026-11-26', el25), await reservar('2026-11-27', el25), await reservar('2026-11-28', el25)];
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-25', expiresOn: '2026-12-25', saldo: 12 });

    await cancelar(deA[2].bookingId, el25);
    expect(await paquete(a)).toMatchObject({ saldo: 1, startsOn: '2026-11-23', expiresOn: '2026-12-23' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-25', expiresOn: '2026-12-25', saldo: 12 });

    // El primero vence antes: la clase sale de ahí.
    const otraVez = await reservar('2026-11-28', el25, '08:00');
    expect(otraVez.packageId).toBe(a);
    expect(await paquete(a)).toMatchObject({ saldo: 0 });

    // Cancelada tarde (3 horas antes): la clase se pierde, no regresa y nada se mueve.
    const tarde = at('2026-11-28', '05:00');
    expect(await cancelar(otraVez.bookingId, tarde, 'tarde')).toEqual({ kind: 'tarde' });
    expect(await estado(otraVez.bookingId)).toBe('cancelada_tarde');
    expect(await paquete(a)).toMatchObject({ saldo: 0, expiresOn: '2026-12-23' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-25', expiresOn: '2026-12-25', saldo: 12 });
    expect(await movimientos(a)).toEqual(['alta 3', 'cancelacion 1', 'cancelacion_tarde 0', 'reserva -1', 'reserva -1', 'reserva -1', 'reserva -1']);
    await todoCuadra(tarde);
  });

  it('cambiar una clase del primero a una fecha del de la fila y cancelarla: cada paquete queda con su saldo y la fila en su lugar', async () => {
    const a = await dar('12');
    const b = await dar('3');
    const el20 = at('2026-12-20', '10:00');
    const x = await reservar('2026-12-22', el20);
    expect(x.packageId).toBe(a);
    const m = await cambiar(x.bookingId, '2026-12-24', el20);
    expect(m).toMatchObject({ packageId: b, paquete: 'siguiente' });
    expect(await paquete(a)).toMatchObject({ saldo: 12 });
    expect(await paquete(b)).toMatchObject({ saldo: 2, startsOn: '2026-12-24', expiresOn: '2027-01-23' });
    await todoCuadra(el20);

    expect(await cancelar(m.bookingId, el20)).toEqual({ kind: 'a_tiempo' });
    expect(await paquete(b)).toMatchObject({ saldo: 3, startsOn: '2026-12-24', expiresOn: '2027-01-23' });
    expect(await movimientos(a)).toEqual(['alta 12', 'cambio 1', 'reserva -1']);
    expect(await movimientos(b)).toEqual(['alta 3', 'cambio -1', 'cancelacion 1']);

    // Al revés: una del de la fila a una fecha que todavía cubre el primero.
    const y = await reservar('2026-12-26', el20);
    expect(y.packageId).toBe(b);
    const m2 = await cambiar(y.bookingId, '2026-12-22', el20, '08:00');
    expect(m2).toMatchObject({ packageId: a, paquete: 'otro' });
    expect(await paquete(a)).toMatchObject({ saldo: 11 });
    expect(await paquete(b)).toMatchObject({ saldo: 3, startsOn: '2026-12-24', expiresOn: '2027-01-23' });
    await todoCuadra(el20);
  });

  it('cambiar una clase del de la fila a una fecha del primero con su última clase: el de la fila empieza hoy con todas sus clases', async () => {
    const a = await dar('3');
    const b = await dar('12');
    const el20 = at('2026-12-20', '10:00');
    await reservar('2026-12-21', el20);
    await reservar('2026-12-22', el20);
    const y = await reservar('2026-12-24', el20);
    expect(y.packageId).toBe(b);
    const m = await cambiar(y.bookingId, '2026-12-23', el20);
    expect(m.packageId).toBe(a);
    expect(await paquete(a)).toMatchObject({ saldo: 0 });
    expect(await paquete(b)).toMatchObject({ saldo: 12, startsOn: '2026-12-20', expiresOn: '2027-01-19' });
    await todoCuadra(el20);
  });

  it('una pausa que le regresa clases al primero, ya sin clases, no detiene al de la fila que ya empezó; en esos días reserva con ese', async () => {
    const a = await dar('3');
    const b = await dar('12');
    const el25 = at('2026-11-25', '10:00');
    const deA = [await reservar('2026-11-26', el25), await reservar('2026-11-27', el25), await reservar('2026-11-28', el25)];
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-25', expiresOn: '2026-12-25' });
    await pausar(a, '2026-11-27', '2026-11-30', el25);
    expect((await Promise.all(deA.map((r) => estado(r.bookingId)))).join()).toBe('reservada,cancelada,cancelada');
    expect(await paquete(a)).toMatchObject({ saldo: 2, expiresOn: '2026-12-27' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-25', expiresOn: '2026-12-25', saldo: 12 });
    // El 27 el primero está en pausa: sale del otro, que ya corre.
    expect((await reservar('2026-11-27', el25, '08:00')).packageId).toBe(b);
    // Cambiar una clase a un día en pausa del primero también sale del otro.
    const m = await cambiar(deA[0].bookingId, '2026-11-28', el25, '08:00');
    expect(m.packageId).toBe(b);
    expect(await paquete(a)).toMatchObject({ saldo: 3 });
    expect(await paquete(b)).toMatchObject({ saldo: 10 });
    await todoCuadra(el25);
  });

  it('el reloj, al terminar la pausa del primero: no mueve nada, la pausa queda usada y ya no se quita', async () => {
    const a = await dar('12');
    const p = await pausar(a, '2026-12-01', '2026-12-05');
    const b = await dar('3');
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
    const el6 = at('2026-12-06', '10:00');
    expect((await runBookingTick(db, el6)).pausas).toBe(0);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
    await expect(quitar(p, el6)).rejects.toThrow(NO_EN_CURSO);
    expect((await loadPausas(db, sofia, el6)).get(a)).toMatchObject({ estado: 'usada', quitada: false });
    await expect(pedir(a, '2026-12-10', '2026-12-12', el6)).rejects.toThrow(YA_USASTE);
    await todoCuadra(el6);
  });
});

describe('la pausa (regla 8)', () => {
  it('en cualquier orden: retirar y no aceptar no la gastan; aceptada sí, aunque la quite antes de empezar', async () => {
    const a = await dar('12');
    const r1 = await pedir(a, '2026-12-01', '2026-12-05');
    await withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: r1.requestId }, NOW);
    const r2 = await pedir(a, '2026-12-01', '2026-12-05');
    await resolver(r2.requestId, false);
    const r3 = await pedir(a, '2026-12-02', '2026-12-06');
    await resolver(r3.requestId, true);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28' });

    await expect(pedir(a, '2026-12-10', '2026-12-11')).rejects.toThrow(YA_USASTE);
    await expect(withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: r3.requestId }, NOW)).rejects.toThrow(NO_EN_REVISION);
    await expect(resolver(r3.requestId, true)).rejects.toThrow(NO_EN_REVISION);
    await expect(resolver(r3.requestId, false)).rejects.toThrow(NO_EN_REVISION);
    await expect(resolver(r1.requestId, true)).rejects.toThrow(NO_EN_REVISION);
    await expect(quitar(r1.requestId)).rejects.toThrow(NO_EN_CURSO);
    await expect(quitar(r2.requestId)).rejects.toThrow(NO_EN_CURSO);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28' });

    expect(await quitar(r3.requestId)).toEqual({ ok: true, newExpiry: '2026-12-23' });
    await expect(quitar(r3.requestId)).rejects.toThrow(NO_EN_CURSO);
    await expect(pedir(a, '2026-12-10', '2026-12-11')).rejects.toThrow(YA_USASTE);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-23', saldo: 12 });
    expect((await loadCongelar(db, sofia, NOW))[0]).toMatchObject({ id: a, usada: true, diasQuedan: 0, problema: YA_USASTE });
    await todoCuadra(NOW);
  });

  it('quitarla el mismo día que empieza: se quita entera y ese día ya puede reservar', async () => {
    const a = await dar('12');
    const p = await pausar(a, '2026-12-01', '2026-12-05');
    const el1 = at('2026-12-01', '10:00');
    await expect(reservar('2026-12-01', el1, '19:00')).rejects.toBeInstanceOf(NoCreditError);
    expect(await venceSiQuita(a, el1)).toBe('2026-12-23');
    expect(await quitar(p, el1, '2026-12-23')).toEqual({ ok: true, newExpiry: '2026-12-23' });
    expect(await pausa(p)).toMatchObject({ status: 'quitada', fromDate: '2026-12-01', toDate: '2026-12-05' });
    expect((await reservar('2026-12-01', el1, '19:00')).packageId).toBe(a);
    await todoCuadra(el1);
  });

  it('quitarla el último día: termina ayer, regresa un día y hoy ya puede reservar', async () => {
    const a = await dar('12');
    const p = await pausar(a, '2026-12-01', '2026-12-05');
    const el5 = at('2026-12-05', '10:00');
    expect(await venceSiQuita(a, el5)).toBe('2026-12-27');
    expect(await quitar(p, el5, '2026-12-27')).toEqual({ ok: true, newExpiry: '2026-12-27' });
    expect(await pausa(p)).toMatchObject({ status: 'aceptada', fromDate: '2026-12-01', toDate: '2026-12-04', liftedAt: el5 });
    expect((await reservar('2026-12-05', el5, '19:00')).packageId).toBe(a);
    await expect(quitar(p, el5)).rejects.toThrow(NO_EN_CURSO);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-27' });
    await todoCuadra(el5);
  });

  it('quitarla dos veces, con y sin la fecha que vio: la segunda no mueve nada', async () => {
    const a = await dar('12');
    const b = await dar('3');
    const p = await pausar(a, '2026-12-01', '2026-12-05');
    const el3 = at('2026-12-03', '10:00');
    expect(await quitar(p, el3)).toEqual({ ok: true, newExpiry: '2026-12-25' });
    await expect(quitar(p, el3)).rejects.toThrow(NO_EN_CURSO);
    await expect(quitar(p, el3, '2026-12-25')).rejects.toThrow(NO_EN_CURSO);
    await expect(quitar(p, at('2026-12-04', '10:00'), '2026-12-24')).rejects.toThrow(NO_EN_CURSO);
    await expect(liftFreeze(db, SISTEMA, { studentId: sofia, requestId: p }, el3)).rejects.toThrow(NO_EN_CURSO);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-25' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-26', expiresOn: '2027-01-25' });
    await todoCuadra(el3);
  });

  it('en un paquete en fila no se pide; el día que empieza (porque se acabaron las clases del primero) ya se puede, y el que sigue se recorre con él', async () => {
    const a = await dar('3');
    const b = await dar('12');
    const TODAVIA = 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.';
    await expect(pedir(b, '2026-12-24', '2026-12-26')).rejects.toThrow(TODAVIA);
    await expect(pedir(b, '2026-11-24', '2026-11-26')).rejects.toThrow(TODAVIA);
    expect((await loadCongelar(db, sofia, NOW)).find((p) => p.id === b)).toMatchObject({ enFila: true, problema: TODAVIA });

    for (const d of ['2026-11-24', '2026-11-25', '2026-11-26']) await reservar(d);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23' });
    const p = await pausar(b, '2026-11-27', '2026-11-30');
    expect(await paquete(b)).toMatchObject({ expiresOn: '2026-12-27' });
    const c = await dar('3');
    expect(await paquete(c)).toMatchObject({ startsOn: '2026-12-28', followsId: b });
    expect(await quitar(p)).toEqual({ ok: true, newExpiry: '2026-12-23' });
    expect(await paquete(c)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23' });
    expect(await paquete(a)).toMatchObject({ saldo: 0 });
    await todoCuadra(NOW);
  });

  it('el tope con uno en fila: el primero vence el día de su última clase y el de la fila empieza al día siguiente; cancelarla después no lo regresa más', async () => {
    const a = await dar('12');
    const b = await dar('3');
    const p = await pausar(a, '2026-12-18', '2026-12-22', at('2026-12-17', '10:00'));
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
    const el19 = at('2026-12-19', '10:00');
    const x = await reservar('2026-12-26', el19);
    expect(x.packageId).toBe(a);
    // Sin el tope regresaría al 24 (del 19 al 22 son 4 días).
    expect(await venceSiQuita(a, el19)).toBe('2026-12-26');
    expect(await quitar(p, el19, '2026-12-26')).toEqual({ ok: true, newExpiry: '2026-12-26' });
    expect(await pausa(p)).toMatchObject({ status: 'aceptada', toDate: '2026-12-18' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26' });
    await todoCuadra(el19);

    await cancelar(x.bookingId, el19);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-26', saldo: 12 });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26' });
    await todoCuadra(el19);
  });

  it('la fecha cambió porque canceló en otra pestaña la clase que detenía el vencimiento: no se quita nada hasta que confirma la nueva', async () => {
    const a = await dar('12');
    const b = await dar('3');
    const p = await pausar(a, '2026-12-18', '2026-12-22', at('2026-12-17', '10:00'));
    const el19 = at('2026-12-19', '10:00');
    const x = await reservar('2026-12-26', el19);
    const vio = await venceSiQuita(a, el19);
    expect(vio).toBe('2026-12-26');
    await cancelar(x.bookingId, el19);

    expect(await quitar(p, el19, vio!)).toEqual({ ok: false, reason: 'fecha_cambio', newExpiry: '2026-12-24' });
    expect(await pausa(p)).toMatchObject({ status: 'aceptada', toDate: '2026-12-22', liftedAt: null });
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29' });
    await expect(reservar('2026-12-20', el19)).rejects.toBeInstanceOf(NoCreditError);

    expect(await quitar(p, el19, '2026-12-24')).toEqual({ ok: true, newExpiry: '2026-12-24' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-25', expiresOn: '2027-01-24' });
    await todoCuadra(el19);
  });

  it('la fecha cambió porque pasó la medianoche de Cancún entre la ventana y el botón: le dice la del día nuevo', async () => {
    const a = await dar('12');
    const p = await pausar(a, '2026-12-18', '2026-12-22', at('2026-12-17', '10:00'));
    const vio = await venceSiQuita(a, at('2026-12-19', '23:50'));
    expect(vio).toBe('2026-12-24');
    const yaEsEl20 = at('2026-12-20', '00:10');
    expect(await quitar(p, yaEsEl20, vio!)).toEqual({ ok: false, reason: 'fecha_cambio', newExpiry: '2026-12-25' });
    expect(await venceSiQuita(a, yaEsEl20)).toBe('2026-12-25');
    expect(await quitar(p, yaEsEl20, '2026-12-25')).toEqual({ ok: true, newExpiry: '2026-12-25' });
    expect(await pausa(p)).toMatchObject({ toDate: '2026-12-19' });
    await todoCuadra(yaEsEl20);
  });

  it('una pausa que cruza el fin de año, con uno en fila: al quitarla el 1 de enero las fechas caen en el año nuevo', async () => {
    const el3 = at('2026-12-03', '10:00');
    const a = await dar('12', el3);
    const b = await dar('3', el3);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2027-01-02' });
    const p = await pausar(a, '2026-12-28', '2027-01-05', el3);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2027-01-11' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2027-01-12', expiresOn: '2027-02-11' });
    const anoNuevo = at('2027-01-01', '10:00');
    expect(await venceSiQuita(a, anoNuevo)).toBe('2027-01-06');
    expect(await quitar(p, anoNuevo, '2027-01-06')).toEqual({ ok: true, newExpiry: '2027-01-06' });
    expect(await pausa(p)).toMatchObject({ fromDate: '2026-12-28', toDate: '2026-12-31' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2027-01-07', expiresOn: '2027-02-06' });
    expect((await reservar('2027-01-01', anoNuevo, '19:00')).packageId).toBe(a);
    await todoCuadra(anoNuevo);
  });

  it('las cuentas puras con el 29 de febrero de 2028', () => {
    const base: PackageView = { id: 'A', classes: 12, startsOn: '2028-01-29', expiresOn: '2028-02-28', balance: 5, pauses: [], followsId: null, validityDays: 30 };
    const fila: PackageView = { id: 'B', classes: 12, startsOn: '2028-03-01', expiresOn: '2028-03-31', balance: 12, pauses: [], followsId: 'A', validityDays: 30 };
    expect(filaFechas([base, fila], '2028-02-10', {})).toEqual([{ id: 'B', startsOn: '2028-02-29', expiresOn: '2028-03-30' }]);
    expect(spanDays('2028-02-25', '2028-03-02')).toBe(7);
    // Pausa del 25 de febrero al 2 de marzo (7 días): quitarla el 28 regresa el 28, el 29, el 1 y el 2.
    expect(liftPreview({ expiresOn: '2028-03-06' }, { from: '2028-02-25', to: '2028-03-02' }, '2028-02-28')).toEqual({ newExpiry: '2028-03-02', dias: 4, entera: false });
    expect(addDays('2028-02-28', 2)).toBe('2028-03-01');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });

  it('cerca de la medianoche el día es el de Cancún: a las 11:50 PM del día que empieza se quita entera; a las 12:10 AM, a medias', async () => {
    const a = await dar('12');
    const p = await pausar(a, '2026-12-09', '2026-12-12');
    expect(await quitar(p, at('2026-12-09', '23:50'))).toEqual({ ok: true, newExpiry: '2026-12-23' });
    expect(await pausa(p)).toMatchObject({ status: 'quitada' });

    const otra = await makeStudent(db, 'Otra');
    const a2 = await dar('12', NOW, otra);
    const p2 = await pausar(a2, '2026-12-09', '2026-12-12', NOW, otra);
    const pasada = at('2026-12-10', '00:10');
    expect(await quitar(p2, pasada, undefined, otra)).toEqual({ ok: true, newExpiry: '2026-12-24' });
    expect(await pausa(p2)).toMatchObject({ status: 'aceptada', fromDate: '2026-12-09', toDate: '2026-12-09' });
    await todoCuadra(pasada, otra);
  });

  it('cerca de la medianoche, al aceptarla: a las 11:50 PM del primer día cuenta desde ese día; a las 12:10 AM, desde el siguiente', async () => {
    const a = await dar('12');
    const r = await pedir(a, '2026-12-09', '2026-12-12');
    await resolver(r.requestId, true, at('2026-12-09', '23:50'));
    expect(await pausa(r.requestId)).toMatchObject({ fromDate: '2026-12-09', toDate: '2026-12-12' });
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-27' });

    const otra = await makeStudent(db, 'Otra');
    const a2 = await dar('12', NOW, otra);
    const r2 = await pedir(a2, '2026-12-09', '2026-12-12', NOW, { who: otra });
    await resolver(r2.requestId, true, at('2026-12-10', '00:10'));
    expect(await pausa(r2.requestId)).toMatchObject({ fromDate: '2026-12-10', toDate: '2026-12-12' });
    expect(await paquete(a2)).toMatchObject({ expiresOn: '2026-12-26' });
  });

  it('aceptada cuando ya había empezado, con uno en fila: cuenta desde hoy; quitada ese mismo día regresa todo y ya la usó', async () => {
    const a = await dar('12');
    const b = await dar('3');
    const r = await pedir(a, '2026-12-01', '2026-12-10');
    const el4 = at('2026-12-04', '10:00');
    await resolver(r.requestId, true, el4);
    expect(await pausa(r.requestId)).toMatchObject({ fromDate: '2026-12-04', toDate: '2026-12-10' });
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-30' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-31', expiresOn: '2027-01-30' });
    expect(await quitar(r.requestId, el4)).toEqual({ ok: true, newExpiry: '2026-12-23' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23' });
    await expect(pedir(a, '2026-12-05', '2026-12-06', el4)).rejects.toThrow(YA_USASTE);
    await todoCuadra(el4);
  });

  it('una pausa de 15 días que empieza el día que vence: al quitarla le queda ese día, hoy, y lo puede usar', async () => {
    const a = await dar('12');
    const el20 = at('2026-12-20', '10:00');
    await expect(pedir(a, '2026-12-24', '2026-12-26', el20)).rejects.toThrow('La pausa tiene que empezar a más tardar el día que vence tu paquete.');
    await expect(pedir(a, '2026-12-23', '2027-01-07', el20)).rejects.toThrow('Puedes pausar hasta 15 días.');
    const p = await pausar(a, '2026-12-23', '2027-01-06', el20);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2027-01-07' });
    const el30 = at('2026-12-30', '10:00');
    expect(await venceSiQuita(a, el30)).toBe('2026-12-30');
    expect(await quitar(p, el30, '2026-12-30')).toEqual({ ok: true, newExpiry: '2026-12-30' });
    expect((await reservar('2026-12-30', el30, '19:00')).packageId).toBe(a);
    await expect(reservar('2026-12-31', el30)).rejects.toBeInstanceOf(NoCreditError);
    await todoCuadra(el30);
  });

  it('nadie más la quita, y una fecha que no es fecha no pasa: nada cambia y el error no repite lo que llegó', async () => {
    const a = await dar('12');
    const p = await pausar(a, '2026-12-01', '2026-12-05');
    const otra = await makeStudent(db, 'Otra');
    await expect(liftFreeze(db, alumna(otra), { studentId: sofia, requestId: p }, NOW)).rejects.toThrow(NO_EN_CURSO);
    await expect(liftFreeze(db, alumna(otra), { studentId: otra, requestId: p }, NOW)).rejects.toThrow(NO_EN_CURSO);
    const malas = ['mañana', '2026-02-30', '', '2026-12-23; drop table student'];
    for (const expectedExpiry of malas) {
      const err = await quitarPausa(db, sofia, { requestId: p, expectedExpiry }, NOW).catch((e: Error) => e);
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toBe('No encontramos esa solicitud.');
    }
    expect(await pausa(p)).toMatchObject({ status: 'aceptada', liftedAt: null });
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28' });
  });

  // Duda 1, decidido por el usuario el 2026-12-04 (tarea 29, «si se mueve una se mueve la otra»): al aceptar la pausa
  // del primero, el de la fila se recorre con él. Sus clases de esos días se cancelan con cualquier paquete y regresan
  // al suyo; sale de las listas de espera de esos días, como antes; y en esos días ya no reserva con ninguno.
  it('al aceptar la pausa del primero, la clase de esos días reservada con el de la fila regresa a ese, que se recorre detrás, y sale de sus listas de espera', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const r = await pedir(a, '2026-12-22', '2026-12-26');
    const el20 = at('2026-12-20', '10:00');
    const x24 = await reservar('2026-12-24', el20);
    expect(x24.packageId).toBe(b);
    const llena25 = await clase('2026-12-25', '19:00');
    await fillClass(db, llena25, el20);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: llena25 }, el20);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24' });

    await resolver(r.requestId, true, el20);
    expect(await estado(x24.bookingId)).toBe('cancelada');
    expect(await movimientos(b)).toEqual(['alta 12', 'pausa 1', 'reserva -1']);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 12 });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 12 });
    expect((await db.select({ s: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0].s).toBe('retirada');
    for (const d of ['2026-12-24', '2026-12-25', '2026-12-26']) await expect(reservar(d, el20)).rejects.toBeInstanceOf(NoCreditError);
    await todoCuadra(el20);
  });

  // Duda 2, decidido por el usuario el 2026-12-04: compra otro paquete con el suyo en pausa y el nuevo espera al pausado
  // (regla 1), así que en los días de la pausa no puede reservar aunque acaba de pagar. Solo cambia lo que se le dice:
  // la pausa y «Quitar la pausa», no «No te quedan clases para este día.», al reservar y al cambiar de clase.
  it('dar un paquete mientras el suyo está en pausa: el nuevo espera al pausado y lo que se le dice es la pausa', async () => {
    const a = await dar('12');
    await pausar(a, '2026-12-01', '2026-12-05');
    const r = await reservar('2026-12-07', at('2026-11-30', '10:00'));
    const el2 = at('2026-12-02', '10:00');
    const b = await dar('12', el2);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 11 });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29', followsId: a, saldo: 12 });

    const PAUSA = 'Tu paquete está en pausa y sigue el domingo 6. Quítala y reservas.';
    const el3 = await clase('2026-12-03');
    // Llena: la lista de espera dice lo mismo, al verla y al anotarse con la página abierta de antes (revisión, M3).
    const llena = await clase('2026-12-03', '08:00');
    await fillClass(db, llena, el2);
    expect((await loadEspera(db, llena, sofia, el2))?.noPuedeAnotarse).toBe(PAUSA);
    const errLista = await anotarme(db, sofia, { classId: llena }, el2).catch((e: Error) => e);
    expect(errLista).toBeInstanceOf(NoCreditError);
    expect((errLista as Error).message).toBe(PAUSA);
    expect((await loadClase(db, el3, sofia, el2))?.credit).toEqual({
      kind: 'sin',
      reason: 'pausa',
      text: 'Ese día tu paquete está en pausa.',
      paquetes: false,
      frase: PAUSA,
      accion: { label: 'Quitar la pausa', href: `/mis-clases?quitar=pausa&paquete=${a}` },
    });
    // Si la página se quedó abierta de antes y toca Reservar, la misma frase.
    const err = await reservarEnLaApp(db, sofia, { classId: el3 }, el2).catch((e: Error) => e);
    expect(err).toBeInstanceOf(NoCreditError);
    expect((err as Error).message).toBe(PAUSA);

    // Cambiar de clase: la del 7 no puede ir a un día de la pausa, y se dice por qué.
    const DIA_EN_PAUSA = 'Esa clase queda fuera de tu paquete: ese día está en pausa.';
    const vista = await loadCambio(db, sofia, r.bookingId, el2);
    expect(vista?.fuera).toMatchObject({ '2026-12-02': DIA_EN_PAUSA, '2026-12-03': DIA_EN_PAUSA, '2026-12-04': DIA_EN_PAUSA, '2026-12-05': DIA_EN_PAUSA });
    expect(vista?.fechas).toEqual(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']);
    await expect(cambiar(r.bookingId, '2026-12-03', el2)).rejects.toThrow(DIA_EN_PAUSA);

    // Nada se movió: la pausa sigue, el nuevo espera y pasada la pausa reserva con el pausado.
    expect(await estado(r.bookingId)).toBe('reservada');
    expect((await reservar('2026-12-06', el2)).packageId).toBe(a);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29', followsId: a, saldo: 12 });
    await todoCuadra(el2);
  });
});

describe('la salud en la pausa: el motivo y el texto de «Otro» no salen de la solicitud', () => {
  const SECRETO = 'XQZ-lumbalgia-en-reposo';
  const voces: string[] = [];
  beforeEach(() => {
    voces.length = 0;
    for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...args: unknown[]) => void voces.push(args.map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : JSON.stringify(a))).join(' ')));
  });
  afterEach(() => vi.restoreAllMocks());

  it('pedir, no aceptar, pedir otra vez, aceptar con clases y con uno en fila, y quitar: el texto solo queda en la solicitud', async () => {
    const a = await dar('12');
    await dar('3');
    const x = await reservar('2026-11-27');
    const r1 = await pedir(a, '2026-11-26', '2026-11-30', NOW, { reason: 'otro', reasonNote: SECRETO });
    // Los errores no repiten lo que escribió.
    const errores = [
      await pedir(a, '2026-11-26', '2026-11-30', NOW, { reason: 'otro', reasonNote: `${SECRETO} otra vez` }).catch((e: Error) => e.message),
      await pedir(a, '2026-11-26', '2026-11-30', NOW, { reason: 'otro', reasonNote: `${SECRETO} ${'x'.repeat(140)}` }).catch((e: Error) => e.message),
      await pedir(a, '2026-13-01', '2026-11-30', NOW, { reason: 'otro', reasonNote: SECRETO }).catch((e: Error) => e.message),
      await pedir(a, '2026-11-26', '2026-12-30', NOW, { reason: 'otro', reasonNote: SECRETO }).catch((e: Error) => e.message),
    ];
    expect(errores).toEqual(['Ya tienes una solicitud en revisión.', 'Escríbelo en 140 letras o menos.', 'Revisa las fechas.', 'Ya tienes una solicitud en revisión.']);
    await resolveFreeze(db, SISTEMA, { requestId: r1.requestId, accept: false, note: 'Mejor en enero.' }, NOW);
    const r2 = await pedir(a, '2026-11-26', '2026-11-30', NOW, { reason: 'otro', reasonNote: SECRETO });
    // A ella sí se lo enseña su propia pantalla mientras está en revisión.
    expect((await loadPausas(db, sofia, NOW)).get(a)).toMatchObject({ estado: 'revision', motivo: 'otro', motivoTexto: SECRETO });
    await resolver(r2.requestId, true);
    expect(await estado(x.bookingId)).toBe('cancelada');
    await quitar(r2.requestId, at('2026-11-27', '10:00'));
    await runBookingTick(db, at('2026-11-27', '10:01'));
    // Con otro motivo, lo que venga escrito se descarta.
    const otra = await makeStudent(db, 'Otra');
    const a2 = await dar('12', NOW, otra);
    const r3 = await pedir(a2, '2026-11-26', '2026-11-30', NOW, { reason: 'enfermedad', reasonNote: SECRETO, who: otra });
    expect(await pausa(r3.requestId)).toMatchObject({ reason: 'enfermedad', reasonNote: null });
    await resolver(r3.requestId, true);

    const tablas = (await db.execute(sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`)).rows as { table_name: string }[];
    expect(tablas.length).toBeGreaterThan(20);
    const conElTexto: string[] = [];
    for (const { table_name } of tablas) {
      const r = await db.execute(sql.raw(`select count(*)::int as n from "${table_name}" x where row_to_json(x)::text like '%${SECRETO}%'`));
      if ((r.rows[0] as { n: number }).n > 0) conElTexto.push(table_name);
    }
    expect(conElTexto).toEqual(['freeze_request']);
    // El motivo tampoco va en los avisos, los movimientos ni la bitácora.
    for (const t of ['student_notification', 'credit_movement', 'audit_log']) {
      const r = await db.execute(sql.raw(`select count(*)::int as n from "${t}" x where row_to_json(x)::text ~* 'enfermedad|viaje|"otro"'`));
      expect((r.rows[0] as { n: number }).n, t).toBe(0);
    }
    expect(voces.filter((v) => v.includes(SECRETO) || /enfermedad/.test(v))).toEqual([]);
  });
});

describe('cambiar de clase (regla 5)', () => {
  it('lo que dice el horario de «Elige tu nueva clase» es lo que hace el cambio, fecha por fecha, con pausa, fila e Ilimitado', async () => {
    const a = await dar('3');
    const i = await dar('ilimitado');
    const el20 = at('2026-12-20', '06:00');
    // El primero está en pausa el 21 y el 22 y vence el 25; el Ilimitado espera desde el 26.
    await pausar(a, '2026-12-21', '2026-12-22', el20);
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-25' });
    expect(await paquete(i)).toMatchObject({ startsOn: '2026-12-26' });
    const x = await reservar('2026-12-24', el20);
    expect(x.packageId).toBe(a);
    expect((await reservar('2026-12-26', el20)).packageId).toBe(i);

    const cambio = await loadCambio(db, sofia, x.bookingId, el20);
    expect(cambio?.cerrado).toBeNull();
    expect(cambio?.fechas).toEqual(['2026-12-20', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-27']);
    expect(cambio?.fuera['2026-12-26']).toBe('Ese día ya tienes tu clase del Ilimitado.');

    const ROLLBACK = new Error('deshacer');
    for (let n = 0; n <= 7; n++) {
      const date = addDays('2026-12-20', n);
      const toClassId = await clase(date, '18:00');
      let resultado: string | null = null;
      await db
        .transaction(async (tx) => {
          resultado = await moveBooking(tx as unknown as Db, alumna(sofia), { studentId: sofia, bookingId: x.bookingId, toClassId }, el20).then(
            () => null,
            (e: Error) => e.message,
          );
          throw ROLLBACK;
        })
        .catch((e) => {
          if (e !== ROLLBACK) throw e;
        });
      expect(resultado, date).toBe(cambio!.fuera[date] ?? null);
    }
    expect(await estado(x.bookingId)).toBe('reservada');
    await todoCuadra(el20);
  });

  it('con un Ilimitado y un paquete de clases corriendo a la vez: cada cambio regresa y toma del paquete que toca', async () => {
    const a = await dar('3');
    const deA = [await reservar('2026-11-24'), await reservar('2026-11-25'), await reservar('2026-11-26')];
    const el24 = at('2026-11-24', '10:00');
    // Sin clases en el primero, el Ilimitado empieza hoy (sin fila) y vence un día después que el otro.
    const i = await dar('ilimitado', el24);
    expect(await paquete(i)).toMatchObject({ startsOn: '2026-11-24', expiresOn: '2026-12-24', followsId: null });
    await cancelar(deA[2].bookingId, el24);
    expect(await paquete(a)).toMatchObject({ saldo: 1 });

    // El de clases vence primero: la primera del día sale de ahí y la segunda, del Ilimitado.
    const x = await reservar('2026-11-27', el24);
    expect(x.packageId).toBe(a);
    const z = await reservar('2026-11-27', el24, '08:00');
    expect(z.packageId).toBe(i);
    await expect(reservar('2026-11-27', el24, '09:00')).rejects.toBeInstanceOf(NoCreditError);

    // Cambia la del Ilimitado a otra hora del mismo día: su día queda libre al soltarla y la vuelve a tomar con él.
    const z2 = await cambiar(z.bookingId, '2026-11-27', el24, '09:00');
    expect(z2).toMatchObject({ packageId: i, paquete: 'mismo' });
    // Cambia la del paquete de clases a un día sin nada: regresa y se vuelve a tomar del mismo (vence primero).
    const x2 = await cambiar(x.bookingId, '2026-11-28', el24);
    expect(x2).toMatchObject({ packageId: a, paquete: 'mismo' });
    expect(await paquete(a)).toMatchObject({ saldo: 0 });
    // Cambia la del Ilimitado al 28, donde ya tiene la del paquete de clases: el Ilimitado tiene libre ese día.
    const z3 = await cambiar(z2.bookingId, '2026-11-28', el24, '08:00');
    expect(z3).toMatchObject({ packageId: i, paquete: 'mismo' });
    await expect(reservar('2026-11-28', el24, '09:00')).rejects.toBeInstanceOf(NoCreditError);
    expect(await movimientos(i)).toEqual(['alta 0', 'cambio 0', 'cambio 0', 'cambio 0', 'cambio 0', 'reserva 0']);
    await todoCuadra(el24);
  });
});

describe('si dos paquetes vencen el mismo día (regla 1, decidido por el usuario el 2026-12-05)', () => {
  // La muestra se gasta el día que empieza; el de 12 que esperaba detrás empieza ese mismo día y vence igual. Cancela a
  // tiempo la clase de la muestra: la siguiente sale de la muestra, la más vieja (antes dependía del id, al azar).
  it('la muestra se gasta el día que empieza, el de la fila empieza ese día y vence igual; recupera la de la muestra: la siguiente es de la muestra', async () => {
    const m = await dar('muestra');
    const doce = await dar('12');
    const x = await reservar('2026-11-24');
    expect(x.packageId).toBe(m);
    expect(await paquete(doce)).toMatchObject({ startsOn: '2026-11-23', followsId: m });
    expect((await paquete(m)).expiresOn).toBe((await paquete(doce)).expiresOn);
    await cancelar(x.bookingId);
    expect(await paquete(m)).toMatchObject({ saldo: 1 });
    expect((await reservar('2026-11-25')).packageId).toBe(m);
    expect(await paquete(doce)).toMatchObject({ saldo: 12 });
    await todoCuadra(NOW);
  });
});

describe('el Ilimitado y la cancelada tarde (H9) con uno en fila', () => {
  it('encendido: la cancelada tarde gasta el día y el paquete de la fila no la rescata; apagado, ese día reserva otra con el Ilimitado', async () => {
    const i = await dar('ilimitado');
    const b = await dar('12');
    const x = await reservar('2026-11-24');
    const tarde = at('2026-11-24', '03:00');
    expect(await cancelar(x.bookingId, tarde, 'tarde')).toEqual({ kind: 'tarde' });
    await expect(reservar('2026-11-24', tarde, '19:00')).rejects.toBeInstanceOf(NoCreditError);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', saldo: 12 });

    await reglas({ ilimitadoTardeGastaDia: false });
    expect((await reservar('2026-11-24', tarde, '19:00')).packageId).toBe(i);
    await todoCuadra(tarde);
  });

  // Duda 3, decidido por el usuario el 2026-12-04: si el estudio cancela la clase que ella canceló tarde, se le regresa
  // lo que le costó cancelarla tarde. Con el Ilimitado, el día: ese día puede reservar otra.
  it('Ilimitado: canceló tarde y luego el estudio canceló esa clase: se le regresa el día y reserva otra', async () => {
    const i = await dar('ilimitado');
    const b = await dar('12');
    const x = await reservar('2026-11-24');
    const tarde = at('2026-11-24', '03:00');
    await cancelar(x.bookingId, tarde, 'tarde');
    await expect(reservar('2026-11-24', tarde, '19:00')).rejects.toBeInstanceOf(NoCreditError);
    await cancelClass(db, SISTEMA, { classId: await clase('2026-11-24') }, at('2026-11-24', '04:00'));
    expect(await estado(x.bookingId)).toBe('cancelada');
    expect(await avisos()).toContain(`cancelada:${x.bookingId}`);
    const despues = at('2026-11-24', '04:05');
    expect((await reservar('2026-11-24', despues, '19:00')).packageId).toBe(i);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', saldo: 12 });
    await todoCuadra(despues);
  });

  it('con clases y uno en fila: la que canceló tarde era su última; la clase regresa al primero y el de la fila, que ya empezó, se queda', async () => {
    const a = await dar('3');
    const b = await dar('12');
    // Reserva sus tres clases el 25: ese día se le acaban y el de la fila empieza el 25, así vence el 25 de diciembre,
    // dos días después del primero (sin empate: con el mismo vencimiento, la regla 1 desempata por id).
    const el25 = at('2026-11-25', '10:00');
    const deA = [await reservar('2026-11-26', el25), await reservar('2026-11-27', el25), await reservar('2026-11-28', el25)];
    expect(deA.map((r) => r.packageId)).toEqual([a, a, a]);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-25', expiresOn: '2026-12-25', saldo: 12 });
    await cancelar(deA[2].bookingId, at('2026-11-28', '03:00'), 'tarde');
    expect(await paquete(a)).toMatchObject({ saldo: 0 });
    const el28 = at('2026-11-28', '04:00');
    await cancelClass(db, SISTEMA, { classId: await clase('2026-11-28') }, el28);
    expect(await paquete(a)).toMatchObject({ saldo: 1, expiresOn: '2026-12-23' });
    expect(await movimientos(a)).toEqual(['alta 3', 'cancelacion_tarde 0', 'clase_cancelada 1', 'reserva -1', 'reserva -1', 'reserva -1']);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-25', expiresOn: '2026-12-25', saldo: 12 });
    // La siguiente que reserve sale del primero, que vence antes (regla 1).
    expect((await reservar('2026-11-29', el28)).packageId).toBe(a);
    await todoCuadra(el28);
  });
});

describe('los avisos del paquete con uno detrás (regla 1)', () => {
  /** A y B de 3 clases. A se acaba, B empieza y también se acaba; después A recupera sus tres clases. */
  async function soloLeQuedaElPrimero() {
    const a = await dar('3');
    const b = await dar('3');
    const el25 = at('2026-11-25', '10:00');
    const deA = [await reservar('2026-11-26', el25), await reservar('2026-11-27', el25), await reservar('2026-11-28', el25)];
    for (const d of ['2026-11-29', '2026-11-30', '2026-12-01']) expect((await reservar(d, el25)).packageId).toBe(b);
    for (const r of deA) await cancelar(r.bookingId, el25);
    expect(await paquete(a)).toMatchObject({ saldo: 3, expiresOn: '2026-12-23' });
    expect(await paquete(b)).toMatchObject({ saldo: 0, startsOn: '2026-11-25', followsId: a });
    return { a, b, el25 };
  }

  // «Te quedan pocas clases» cuenta la suma de sus paquetes (duda 4) con la clave del último que vence, le queden clases
  // o no (revisión del 2026-12-04, M1). Aquí la suma bajó a 2 cuando se gastaba B y ese aviso ya salió con la clave de B;
  // al recuperar A sus tres y volver a bajar a 2, la clave sigue siendo la de B: no se repite (solo vuelve a salir al
  // recibir otro paquete).
  it('«Te quedan pocas clases» sale una vez con la clave del último, aunque ya no tenga clases, y no se repite al recuperar clases', async () => {
    const { a, b, el25 } = await soloLeQuedaElPrimero();
    expect((await avisos()).filter((k) => k.startsWith('pocas:'))).toEqual([`pocas:${b}`]);
    expect((await reservar('2026-11-26', el25, '08:00')).packageId).toBe(a);
    expect(await paquete(a)).toMatchObject({ saldo: 2 });
    expect((await avisos()).filter((k) => k.startsWith('pocas:'))).toEqual([`pocas:${b}`]);
  });

  // El 19 de diciembre le quedan 3 clases y vence en 4 días: sale el aviso y Mis clases lo marca (`porVencer`).
  it('«Tu paquete vence» sale cuando el paquete que lo seguía ya empezó y ya no tiene clases', async () => {
    const { a } = await soloLeQuedaElPrimero();
    const el19 = at('2026-12-19', '10:00');
    await sendExpiryNotices(db, el19);
    expect(await avisos()).toContain(`vence:${a}:2026-12-23`);
    expect((await loadMisClases(db, sofia, el19)).paquetes.find((p) => p.id === a)).toMatchObject({ porVencer: 4 });
  });

  it('con el que lo sigue ya empezado y todavía con clases, no sale ninguno de los dos ni Mis clases lo marca', async () => {
    const a = await dar('3');
    const b = await dar('3');
    const el25 = at('2026-11-25', '10:00');
    const deA = [await reservar('2026-11-26', el25), await reservar('2026-11-27', el25), await reservar('2026-11-28', el25)];
    // A se acabó: B empieza hoy, con sus tres clases. Después A recupera las suyas.
    expect(await paquete(b)).toMatchObject({ saldo: 3, startsOn: '2026-11-25', followsId: a });
    for (const r of deA) await cancelar(r.bookingId, el25);
    expect((await reservar('2026-11-26', el25, '08:00')).packageId).toBe(a);
    expect(await paquete(a)).toMatchObject({ saldo: 2 });
    const el19 = at('2026-12-19', '10:00');
    await sendExpiryNotices(db, el19);
    expect((await avisos()).filter((k) => k.startsWith('pocas:') || k.startsWith('vence:'))).toEqual([]);
    expect((await loadMisClases(db, sofia, el19)).paquetes.find((p) => p.id === a)).toMatchObject({ porVencer: null });
  });

  it('con el que lo sigue todavía esperando, no sale ninguno de los dos (como dice la regla 1)', async () => {
    const a = await dar('3');
    await dar('3');
    await reservar('2026-11-24');
    expect(await paquete(a)).toMatchObject({ saldo: 2 });
    await sendExpiryNotices(db, at('2026-12-19', '10:00'));
    expect((await avisos()).filter((k) => k.startsWith('pocas:') || k.startsWith('vence:'))).toEqual([]);
  });

  // Decidido por el usuario el 2026-12-04: «Te quedan pocas clases» cuenta las clases de todos sus paquetes vigentes
  // (el que usa y los de la fila), como el saldo del menú.
  it('«Te quedan pocas clases» no sale si el de la fila baja a 2 mientras al que está usando le quedan muchas', async () => {
    await dar('12');
    const b = await dar('3');
    // Una clase para después del vencimiento del primero (el 23) se reserva con el de la fila.
    expect((await reservar('2026-12-24', at('2026-12-20', '10:00'))).packageId).toBe(b);
    expect(await paquete(b)).toMatchObject({ saldo: 2 });
    expect((await avisos()).filter((k) => k.startsWith('pocas:'))).toEqual([]);
  });

  it('cuando la suma de todos baja a 2 sale una sola vez, con la clave de su último paquete', async () => {
    const a = await dar('3');
    const b = await dar('3');
    const el25 = at('2026-11-25', '10:00');
    for (const d of ['2026-11-26', '2026-11-27', '2026-11-28']) expect((await reservar(d, el25)).packageId).toBe(a);
    expect((await avisos()).filter((k) => k.startsWith('pocas:'))).toEqual([]);
    expect((await reservar('2026-11-29', el25)).packageId).toBe(b);
    expect((await reservar('2026-11-30', el25)).packageId).toBe(b);
    expect((await avisos()).filter((k) => k.startsWith('pocas:'))).toEqual([`pocas:${b}`]);
  });

  // Revisión del 2026-12-04 (M1): el de la fila se gasta con clases en sus días y la suma vuelve a bajar a 2. La clave es
  // la del de la fila (el último que vence, aunque ya no tenga clases), no la del primero, que ya había avisado.
  // Revisión del 2026-12-05 (I1): la clave es la del paquete que se le dio al último, no la del que vence al último. Un
  // paquete de 4 clases y 60 días se gasta y avisa; el de 3 que recibe después empieza ya y vence antes que el de 60.
  it('un paquete nuevo que vence antes que el gastado: al bajar a 2, sale otra vez con la clave del nuevo', async () => {
    await db.insert(packageType).values({ key: '4x60', name: '4 clases', priceCents: 80000, classes: 4, validityDays: 60, sortOrder: 9 });
    const a = await dar('4x60');
    expect(await paquete(a)).toMatchObject({ expiresOn: '2027-01-22' });
    for (const d of ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']) expect((await reservar(d)).packageId).toBe(a);
    expect((await avisos()).filter((k) => k.startsWith('pocas:'))).toEqual([`pocas:${a}`]);
    const b = await dar('3');
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23', followsId: null });
    expect((await reservar('2026-11-28')).packageId).toBe(b);
    expect((await avisos()).filter((k) => k.startsWith('pocas:')).sort()).toEqual([`pocas:${a}`, `pocas:${b}`].sort());
    await todoCuadra(NOW);
  });

  it('se gasta el de la fila y la suma vuelve a 2: sale otra vez, con la clave del de la fila', async () => {
    const a = await dar('3');
    await reservar('2026-11-24');
    expect((await avisos()).filter((k) => k.startsWith('pocas:'))).toEqual([`pocas:${a}`]);
    const b = await dar('3');
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24', followsId: a });
    const el19 = at('2026-12-19', '10:00');
    for (const d of ['2026-12-24', '2026-12-25', '2026-12-26']) expect((await reservar(d, el19)).packageId).toBe(b);
    expect(await paquete(a)).toMatchObject({ saldo: 2 });
    expect((await avisos()).filter((k) => k.startsWith('pocas:')).sort()).toEqual([`pocas:${a}`, `pocas:${b}`].sort());
    await todoCuadra(el19);
  });
});

describe('varias cosas seguidas, con todo revisado al final de cada paso', () => {
  it('tres paquetes, pausa aceptada tarde, clases en los días recorridos, cambio al de la fila, cancelaciones y quitar la pausa', async () => {
    const a = await dar('3');
    const b = await dar('3');
    const c = await dar('ilimitado');
    const el13 = at('2026-12-13', '10:00');
    const r = await pedir(a, '2026-12-14', '2026-12-20', el13);
    await todoCuadra(el13);
    const el16 = at('2026-12-16', '10:00');
    await resolver(r.requestId, true, el16);
    // Del 16 al 20 son 5 días: A vence el 28, B va del 29 de diciembre al 28 de enero y C desde el 29 de enero.
    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28' });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
    expect(await paquete(c)).toMatchObject({ startsOn: '2027-01-29', expiresOn: '2027-02-28' });
    await todoCuadra(el16);

    const el21 = at('2026-12-21', '10:00');
    const x = await reservar('2026-12-27', el21);
    const y = await reservar('2026-12-28', el21);
    expect([x.packageId, y.packageId]).toEqual([a, a]);
    await todoCuadra(el21);
    const el22 = at('2026-12-22', '10:00');
    const z = await reservar('2026-12-29', el22);
    expect(z.packageId).toBe(b);
    // La del 27 pasa al 29 a otra hora: sale del de la fila y al primero le regresa.
    const x2 = await cambiar(x.bookingId, '2026-12-29', el22, '08:00');
    expect(x2).toMatchObject({ packageId: b, paquete: 'siguiente' });
    expect(await paquete(a)).toMatchObject({ saldo: 2 });
    expect(await paquete(b)).toMatchObject({ saldo: 1, startsOn: '2026-12-29' });
    await todoCuadra(el22);

    // Se acaban las clases del primero: B empieza hoy y C lo sigue desde su vencimiento nuevo.
    await reservar('2026-12-23', el22);
    await reservar('2026-12-24', el22);
    expect(await paquete(a)).toMatchObject({ saldo: 0 });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-22', expiresOn: '2027-01-21', saldo: 1 });
    expect(await paquete(c)).toMatchObject({ startsOn: '2027-01-22', expiresOn: '2027-02-21' });
    await todoCuadra(el22);

    // La última de B: C (Ilimitado) empieza hoy.
    expect((await reservar('2026-12-26', el22)).packageId).toBe(b);
    expect(await paquete(c)).toMatchObject({ startsOn: '2026-12-22', expiresOn: '2027-01-21' });
    expect((await reservar('2026-12-25', el22)).packageId).toBe(c);
    await todoCuadra(el22);

    await cancelar(y.bookingId, el22);
    await cancelar(z.bookingId, el22);
    expect(await paquete(a)).toMatchObject({ saldo: 1, expiresOn: '2026-12-28' });
    expect(await paquete(b)).toMatchObject({ saldo: 1, startsOn: '2026-12-22' });
    await todoCuadra(el22);
    await runBookingTick(db, at('2026-12-30', '10:00'));
    await todoCuadra(at('2026-12-30', '10:00'));
  });
});
