import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db, Tx } from '@/db';
import { booking, creditMovement, freezeRequest, setting, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { loadPausas } from '@/lib/alumna/congelar';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { NoCreditError, balanceOf } from '@/lib/booking/core';
import { liftFreeze, requestFreeze, resolveFreeze, withdrawFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { acceptOffer, joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

/** Algo que corre dentro de la transacción justo antes de bloquear a la alumna, una sola vez. */
const hook = vi.hoisted(() => ({ beforeLockStudent: undefined as undefined | ((tx: Tx) => Promise<void>) }));
vi.mock('@/lib/booking/core', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/booking/core')>();
  return {
    ...real,
    lockStudent: async (tx: Tx, studentId: string) => {
      const h = hook.beforeLockStudent;
      hook.beforeLockStudent = undefined;
      if (h) await h(tx);
      return real.lockStudent(tx, studentId);
    },
  };
});

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
const NOW = at('2026-11-23', '10:00');
/** La pausa de las pruebas: del jueves 26 de noviembre al miércoles 2 de diciembre, 7 días. */
const PAUSA = { fromDate: '2026-11-26', toDate: '2026-12-02', reason: 'viaje' as const };

const request = (over: Partial<typeof PAUSA> = {}, now = NOW) => requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: pkg, ...PAUSA, ...over }, now);
const reqOf = async (id: string) => (await db.select().from(freezeRequest).where(eq(freezeRequest.id, id)))[0];
const pkgOf = async () => (await db.select().from(studentPackage).where(eq(studentPackage.id, pkg)))[0];
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  hook.beforeLockStudent = undefined;
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

describe('pedir una pausa', () => {
  it('queda en revisión, dice cuántos días son y cuándo vencería; nada más cambia', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    const r = await request();
    expect(r).toMatchObject({ days: 7, newExpiry: '2026-12-30' });
    expect(await reqOf(r.requestId)).toMatchObject({ status: 'en_revision', fromDate: '2026-11-26', toDate: '2026-12-02', reason: 'viaje' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-23');
    expect(await statusOf(b.bookingId)).toBe('reservada');
  });

  it('una sola en revisión a la vez; al retirarla puede pedir otra', async () => {
    const r = await request();
    await expect(request({ fromDate: '2026-12-05', toDate: '2026-12-06' })).rejects.toThrow('Ya tienes una solicitud en revisión.');
    await withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: r.requestId }, NOW);
    expect((await reqOf(r.requestId)).status).toBe('retirada');
    await request({ fromDate: '2026-12-05', toDate: '2026-12-06' });
  });

  it('revisa el paquete, el motivo y las fechas', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(requestFreeze(db, alumna(mariana), { studentId: mariana, packageId: pkg, ...PAUSA }, NOW)).rejects.toThrow('No encontramos ese paquete.');
    await expect(requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: pkg, ...PAUSA, reason: 'flojera' as never }, NOW)).rejects.toThrow('Elige un motivo.');
    await expect(request({ fromDate: '2026-11-31' })).rejects.toThrow('Revisa las fechas.');
    await expect(request({ toDate: '2026-12-11' })).rejects.toThrow('Puedes pausar hasta 15 días.');
  });

  it('una alumna no pide ni retira por otra', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(requestFreeze(db, alumna(mariana), { studentId: sofia, packageId: pkg, ...PAUSA }, NOW)).rejects.toThrow('No encontramos ese paquete.');
    expect(await db.select().from(freezeRequest)).toEqual([]);
    const r = await request();
    await expect(withdrawFreeze(db, alumna(mariana), { studentId: sofia, requestId: r.requestId }, NOW)).rejects.toThrow('Esa solicitud ya no está en revisión.');
    expect((await reqOf(r.requestId)).status).toBe('en_revision');
  });

  it('no retira la de otra alumna ni una ya resuelta', async () => {
    const r = await request();
    const mariana = await makeStudent(db, 'Mariana');
    await expect(withdrawFreeze(db, alumna(mariana), { studentId: mariana, requestId: r.requestId }, NOW)).rejects.toThrow('Esa solicitud ya no está en revisión.');
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false }, NOW);
    await expect(withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: r.requestId }, NOW)).rejects.toThrow('Esa solicitud ya no está en revisión.');
  });
});

describe('aceptar una pausa', () => {
  it('recorre el vencimiento, regresa las clases de esos días y avisa', async () => {
    const antes = await makeClass(db, studio, '2026-11-25', '07:00');
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    const b1 = await book(db, alumna(sofia), { studentId: sofia, classId: antes }, NOW);
    const b2 = await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    expect(await balanceOf(db, pkg)).toBe(10);
    const r = await request();
    expect(await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW)).toEqual({ status: 'aceptada', regresaron: 1 });
    expect((await pkgOf()).expiresOn).toBe('2026-12-30');
    expect(await statusOf(b1.bookingId)).toBe('reservada');
    expect(await statusOf(b2.bookingId)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(11);
    const [n] = await db
      .select()
      .from(studentNotification)
      .where(and(eq(studentNotification.studentId, sofia), eq(studentNotification.kind, 'pausa_aceptada')));
    expect(n).toMatchObject({ title: 'Tu paquete está en pausa', body: 'Del 26 nov al 2 dic. Ahora vence el 30 dic.' });
  });

  it('en esos días ya no puede reservar; después sí', async () => {
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW)).rejects.toBeInstanceOf(NoCreditError);
    const despues = await makeClass(db, studio, '2026-12-03', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: despues }, at('2026-11-27', '10:00'));
  });

  it('sale de las listas de espera de esos días y su lugar se le ofrece a la que sigue', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '18:00');
    const llena = await fillClass(db, dentro, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    // Otra clase de esos días donde Sofía sí tiene lugar, llena y con Mariana en la fila.
    const otra = await makeClass(db, studio, '2026-11-28', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: otra }, NOW);
    for (let i = 0; i < 4; i++) await book(db, alumna(llena[i].studentId), { studentId: llena[i].studentId, classId: otra }, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const wm = await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: otra }, NOW);
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const entries = await db.select().from(waitlistEntry);
    expect(entries.find((e) => e.id === w.entryId)?.status).toBe('retirada');
    expect(entries.find((e) => e.id === wm.entryId)?.status).toBe('ofrecida');
  });

  it('una pausa por paquete: aceptada ya no se pide otra; retirada o no aceptada, sí (H1)', async () => {
    const a = await request();
    await withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: a.requestId }, NOW);
    const b = await request();
    await resolveFreeze(db, SISTEMA, { requestId: b.requestId, accept: false }, NOW);
    const c = await request();
    await resolveFreeze(db, SISTEMA, { requestId: c.requestId, accept: true }, NOW);
    await expect(request({ fromDate: '2026-12-10', toDate: '2026-12-11' })).rejects.toThrow('Ya usaste la pausa de este paquete.');
  });

  it('en el Ilimitado también regresan sus reservas de esos días, con movimiento en 0', async () => {
    const lucia = await makeStudent(db, 'Lucía');
    const ilimitado = await grantPackage(db, SISTEMA, { studentId: lucia, typeKey: 'ilimitado' }, NOW);
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    const b = await book(db, alumna(lucia), { studentId: lucia, classId: dentro }, NOW);
    const r = await requestFreeze(db, alumna(lucia), { studentId: lucia, packageId: ilimitado, ...PAUSA }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect(await statusOf(b.bookingId)).toBe('cancelada');
    const moves = await db.select().from(creditMovement).where(and(eq(creditMovement.bookingId, b.bookingId), eq(creditMovement.reason, 'pausa')));
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ packageId: ilimitado, delta: 0 });
    expect((await db.select().from(studentPackage).where(eq(studentPackage.id, ilimitado)))[0].expiresOn).toBe('2026-12-30');
  });

  it('si tenía un lugar apartado en esos días, lo suelta y pasa a la siguiente de la fila', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '18:00');
    const llena = await fillClass(db, dentro, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const wm = await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: dentro }, NOW);
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, NOW);
    const before = await db.select().from(waitlistEntry);
    expect(before.find((e) => e.id === w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: llena[0].reformerId });
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const after = await db.select().from(waitlistEntry);
    expect(after.find((e) => e.id === w.entryId)?.status).toBe('retirada');
    expect(after.find((e) => e.id === wm.entryId)).toMatchObject({ status: 'ofrecida', reformerId: llena[0].reformerId });
  });

  it('para todas, salir de una fila donde solo esperaba no libera nada: a las demás no se les vuelve a avisar', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaSinTurnos: true } });
    const dentro = await makeClass(db, studio, '2026-11-27', '18:00');
    const llena = await fillClass(db, dentro, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: dentro }, NOW);
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, NOW);
    const paraTodas = async () => (await db.select().from(studentNotification)).filter((n) => n.kind === 'lugar_para_todas' && n.studentId === mariana);
    expect(await paraTodas()).toHaveLength(1);
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, at('2026-11-23', '10:05'));
    expect(await paraTodas()).toHaveLength(1);
  });

  it('al aceptarla, una oferta de esa clase que ya pasó de su hora se vence y el lugar pasa a la siguiente', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '18:00');
    const llena = await fillClass(db, dentro, NOW);
    const ana = await makeStudent(db, 'Ana');
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const wa = await joinWaitlist(db, alumna(ana), { studentId: ana, classId: dentro }, NOW);
    const wm = await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: dentro }, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, NOW);
    const r = await request();
    // La oferta de Ana venció a las 10:30 y el reloj no ha pasado.
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, at('2026-11-23', '10:35'));
    const after = await db.select().from(waitlistEntry);
    expect(after.find((e) => e.id === w.entryId)?.status).toBe('retirada');
    expect(after.find((e) => e.id === wa.entryId)?.status).toBe('vencida');
    expect(after.find((e) => e.id === wm.entryId)).toMatchObject({ status: 'ofrecida', reformerId: llena[0].reformerId });
    const avisos = (await db.select().from(studentNotification)).filter((n) => n.kind === 'tiempo_acabado');
    expect(avisos.map((n) => n.studentId)).toEqual([ana]);
  });

  it('una alumna no la resuelve, ni la suya', async () => {
    const r = await request();
    await expect(resolveFreeze(db, alumna(sofia) as never, { requestId: r.requestId, accept: true }, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    expect((await reqOf(r.requestId)).status).toBe('en_revision');
    expect((await pkgOf()).expiresOn).toBe('2026-12-23');
  });

  it('no se resuelve dos veces', async () => {
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    await expect(resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW)).rejects.toThrow('Esa solicitud ya no está en revisión.');
    expect((await pkgOf()).expiresOn).toBe('2026-12-30');
  });

  // PGlite tiene una sola conexión: aquí no puede entrar una reserva de otra transacción a la mitad. La reserva se
  // inserta dentro de la misma transacción, justo antes de bloquear a la alumna; así se prueba que la revisión la ve,
  // que se repite el intento y que el primero se deshace entero. Que una reserva confirmada por otra conexión se
  // recoja en el segundo intento se prueba con Postgres real (tarea 14).
  it('si entre la lectura y el bloqueo aparece una reserva en esos días, vuelve a empezar', async () => {
    const r = await request();
    const nueva = await makeClass(db, studio, '2026-11-29', '07:00');
    let injected: string | undefined;
    // Una reserva que llega justo después de leer qué clases bloquear: su clase no quedó bloqueada.
    hook.beforeLockStudent = async (tx) => {
      const [b] = await tx
        .insert(booking)
        .values({ studentId: sofia, classId: nueva, reformerId: studio.reformers[0].id, packageId: pkg, createdAt: NOW, updatedAt: NOW })
        .returning({ id: booking.id });
      injected = b.id;
    };
    let attempts = 0;
    const counting = new Proxy(db, {
      get: (t, k) => (k === 'transaction' ? (...a: Parameters<Db['transaction']>) => (attempts++, t.transaction(...a)) : Reflect.get(t, k)),
    });
    expect(await resolveFreeze(counting, SISTEMA, { requestId: r.requestId, accept: true }, NOW)).toEqual({ status: 'aceptada', regresaron: 0 });
    expect(attempts).toBe(2);
    // El primer intento se deshizo entero: nada se canceló en una clase sin bloquear.
    expect(injected).toBeDefined();
    expect(await db.select().from(booking).where(eq(booking.id, injected!))).toEqual([]);
    expect((await pkgOf()).expiresOn).toBe('2026-12-30');
  });
});

describe('aceptar una pausa que ya empezó', () => {
  const HOY = at('2026-11-28', '10:00');

  it('cuenta desde hoy: lo que ya tomó se queda y solo se recorren los días que faltan', async () => {
    const ayer = await makeClass(db, studio, '2026-11-27', '07:00');
    const hoyTemprano = await makeClass(db, studio, '2026-11-28', '07:00');
    const hoyTarde = await makeClass(db, studio, '2026-11-28', '18:00');
    const b1 = await book(db, alumna(sofia), { studentId: sofia, classId: ayer }, NOW);
    const b2 = await book(db, alumna(sofia), { studentId: sofia, classId: hoyTemprano }, NOW);
    const b3 = await book(db, alumna(sofia), { studentId: sofia, classId: hoyTarde }, NOW);
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, HOY);
    expect(await reqOf(r.requestId)).toMatchObject({ status: 'aceptada', fromDate: '2026-11-28', toDate: '2026-12-02' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-28');
    expect(await statusOf(b1.bookingId)).toBe('reservada');
    expect(await statusOf(b2.bookingId)).toBe('reservada');
    expect(await statusOf(b3.bookingId)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(10);
    const [n] = await db.select().from(studentNotification).where(eq(studentNotification.kind, 'pausa_aceptada'));
    expect(n.body).toBe('Del 28 nov al 2 dic. Ahora vence el 28 dic.');
    // Los días que ya habían pasado no se le gastaron (vence el 28, no el 30). Y ya usó su pausa (H1).
    await expect(request({ fromDate: '2026-12-10', toDate: '2026-12-20' }, HOY)).rejects.toThrow('Ya usaste la pausa de este paquete.');
  });

  it('si sus fechas ya pasaron o el paquete ya venció, no se acepta y nada cambia', async () => {
    const r = await request();
    await expect(resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, at('2026-12-03', '10:00'))).rejects.toThrow('Esas fechas ya pasaron.');
    expect((await reqOf(r.requestId)).status).toBe('en_revision');
    await withdrawFreeze(db, alumna(sofia), { studentId: sofia, requestId: r.requestId }, NOW);

    const tarde = await request({ fromDate: '2026-12-20', toDate: '2026-12-30' });
    await expect(resolveFreeze(db, SISTEMA, { requestId: tarde.requestId, accept: true }, at('2026-12-24', '10:00'))).rejects.toThrow('Ese paquete ya venció.');
    expect((await reqOf(tarde.requestId)).status).toBe('en_revision');
    expect((await pkgOf()).expiresOn).toBe('2026-12-23');
    // No aceptarla sí se puede.
    expect(await resolveFreeze(db, SISTEMA, { requestId: tarde.requestId, accept: false }, at('2026-12-24', '10:00'))).toEqual({ status: 'no_aceptada' });
  });
});

describe('no aceptar una pausa', () => {
  it('el paquete sigue igual, queda la nota del equipo y se le avisa', async () => {
    const r = await request();
    expect(await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false, note: '  Ya usaste tus 15 días.  ' }, NOW)).toEqual({ status: 'no_aceptada' });
    expect(await reqOf(r.requestId)).toMatchObject({ status: 'no_aceptada', teamNote: 'Ya usaste tus 15 días.' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-23');
    const kinds = (await db.select().from(studentNotification)).map((n) => n.kind);
    expect(kinds).toContain('pausa_no_aceptada');
  });
});

describe('quitar la pausa (regla 8)', () => {
  const lift = (requestId: string, now = NOW) => liftFreeze(db, alumna(sofia), { studentId: sofia, requestId }, now);
  /** La pausa de siempre (26 nov al 2 dic, 7 días), aceptada: vence el 30 de diciembre. */
  const aceptada = async () => {
    const r = await request();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    return r.requestId;
  };

  it('antes de que empiece se quita entera: el vencimiento regresa y ya la usó', async () => {
    const id = await aceptada();
    // Sin aviso a la bandeja: lo hizo ella. Se cuentan todos los avisos (el de «pausa aceptada» ya está), no uno por su clave.
    const avisos = async () => (await db.select({ id: studentNotification.id }).from(studentNotification).where(eq(studentNotification.studentId, sofia))).length;
    const antes = await avisos();
    expect(await lift(id)).toEqual({ ok: true, newExpiry: '2026-12-23' });
    expect(await reqOf(id)).toMatchObject({ status: 'quitada', liftedAt: NOW, fromDate: '2026-11-26', toDate: '2026-12-02' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-23');
    expect(await avisos()).toBe(antes);
    await expect(request({ fromDate: '2026-12-10', toDate: '2026-12-11' })).rejects.toThrow('Ya usaste la pausa de este paquete.');
  });

  it('ya empezada termina ayer: regresan los días que no usó y desde hoy puede reservar', async () => {
    const id = await aceptada();
    const el28 = at('2026-11-28', '10:00');
    // Del 28 al 2 son 5 días: del 30 de diciembre al 25.
    expect(await lift(id, el28)).toEqual({ ok: true, newExpiry: '2026-12-25' });
    expect(await reqOf(id)).toMatchObject({ status: 'aceptada', fromDate: '2026-11-26', toDate: '2026-11-27', liftedAt: el28 });
    const cls = await makeClass(db, studio, '2026-11-29', '07:00');
    expect((await book(db, alumna(sofia), { studentId: sofia, classId: cls }, el28)).packageId).toBe(pkg);
  });

  it('las clases que canceló la pausa no vuelven solas', async () => {
    const cls = await makeClass(db, studio, '2026-11-27', '07:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const id = await aceptada();
    await lift(id);
    expect(await statusOf(b.bookingId)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('tocar dos veces: la segunda ya no la encuentra y el vencimiento regresa una sola vez', async () => {
    const id = await aceptada();
    const el28 = at('2026-11-28', '10:00');
    await lift(id, el28);
    await expect(lift(id, el28)).rejects.toThrow('Esa pausa ya no está en curso.');
    expect((await pkgOf()).expiresOn).toBe('2026-12-25');
  });

  it('no se quita una en revisión, una que ya terminó, la de otra alumna ni un id inventado', async () => {
    const r = await request();
    await expect(lift(r.requestId)).rejects.toThrow('Esa pausa ya no está en curso.');
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    await expect(lift(r.requestId, at('2026-12-03', '10:00'))).rejects.toThrow('Esa pausa ya no está en curso.');
    const mariana = await makeStudent(db, 'Mariana');
    await expect(liftFreeze(db, alumna(mariana), { studentId: sofia, requestId: r.requestId }, NOW)).rejects.toThrow('Esa pausa ya no está en curso.');
    await expect(liftFreeze(db, alumna(mariana), { studentId: mariana, requestId: r.requestId }, NOW)).rejects.toThrow('Esa pausa ya no está en curso.');
    await expect(lift('no-es-un-id')).rejects.toThrow('Esa pausa ya no está en curso.');
    expect((await pkgOf()).expiresOn).toBe('2026-12-30');
  });

  it('el equipo también la puede quitar', async () => {
    const id = await aceptada();
    expect(await liftFreeze(db, SISTEMA, { studentId: sofia, requestId: id }, NOW)).toEqual({ ok: true, newExpiry: '2026-12-23' });
  });
});

describe('quitar la pausa con clases reservadas después (el tope, decidido por el usuario el 2026-12-04)', () => {
  // El ejemplo del plan: el paquete vence el 11 de diciembre; la pausa del 8 al 12, aceptada, lo recorre al 16.
  const EL5 = at('2026-12-05', '10:00');
  const EL9 = at('2026-12-09', '10:00');
  const lift = (requestId: string, now = EL9) => liftFreeze(db, alumna(sofia), { studentId: sofia, requestId }, now);
  const reservar = async (date: string, now: Date, time = '07:00') => book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, date, time) }, now);
  const venceSiQuita = async (now: Date) => (await loadPausas(db, sofia, now)).get(pkg);
  const pausa = async () => {
    const r = await request({ fromDate: '2026-12-08', toDate: '2026-12-12' }, EL5);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, EL5);
    expect((await pkgOf()).expiresOn).toBe('2026-12-16');
    return r.requestId;
  };

  beforeEach(async () => {
    await db.update(studentPackage).set({ startsOn: '2026-11-11', expiresOn: '2026-12-11' }).where(eq(studentPackage.id, pkg));
  });

  it('el ejemplo del plan: con una clase el 14, al quitarla el 9 vence el 14 y no el 12; la ventana lo dice antes', async () => {
    const id = await pausa();
    const b = await reservar('2026-12-14', at('2026-12-09', '08:00'));
    expect(b.packageId).toBe(pkg);
    expect(await venceSiQuita(EL9)).toMatchObject({ estado: 'pausa', vence: '2026-12-16', venceSiQuita: '2026-12-14' });
    expect(await lift(id)).toEqual({ ok: true, newExpiry: '2026-12-14' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-14');
    expect(await reqOf(id)).toMatchObject({ status: 'aceptada', toDate: '2026-12-08', liftedAt: EL9 });
    expect(await statusOf(b.bookingId)).toBe('reservada');
  });

  it('con dos clases después (el 13 y el 15), vence el 15', async () => {
    const id = await pausa();
    await reservar('2026-12-15', at('2026-12-09', '08:00'));
    await reservar('2026-12-13', at('2026-12-09', '08:00'));
    expect(await venceSiQuita(EL9)).toMatchObject({ venceSiQuita: '2026-12-15' });
    expect(await lift(id)).toEqual({ ok: true, newExpiry: '2026-12-15' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-15');
  });

  it('una clase antes del vencimiento que quedaría no cambia nada: vence el 12', async () => {
    const id = await pausa();
    await reservar('2026-12-07', EL5);
    expect(await venceSiQuita(EL9)).toMatchObject({ venceSiQuita: '2026-12-12' });
    expect(await lift(id)).toEqual({ ok: true, newExpiry: '2026-12-12' });
  });

  it('una clase después que canceló a tiempo no cuenta: vence el 12', async () => {
    const id = await pausa();
    const b = await reservar('2026-12-14', at('2026-12-09', '08:00'));
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: b.bookingId }, at('2026-12-09', '09:00'));
    expect(await statusOf(b.bookingId)).toBe('cancelada');
    expect(await venceSiQuita(EL9)).toMatchObject({ venceSiQuita: '2026-12-12' });
    expect(await lift(id)).toEqual({ ok: true, newExpiry: '2026-12-12' });
  });

  it('quitada entera antes de empezar, con una clase en los días que se recorrieron: también el tope', async () => {
    const id = await pausa();
    const el7 = at('2026-12-07', '10:00');
    await reservar('2026-12-13', at('2026-12-07', '08:00'));
    // Sin el tope regresaría al 11, el vencimiento de antes de la pausa.
    expect(await venceSiQuita(el7)).toMatchObject({ venceSiQuita: '2026-12-13' });
    expect(await lift(id, el7)).toEqual({ ok: true, newExpiry: '2026-12-13' });
    expect(await reqOf(id)).toMatchObject({ status: 'quitada', fromDate: '2026-12-08', toDate: '2026-12-12' });
    expect((await pkgOf()).expiresOn).toBe('2026-12-13');
  });

  describe('una oferta abierta de la lista de espera también cuenta (decidido por el usuario el 2026-12-04)', () => {
    const at9 = (time: string) => at('2026-12-09', time);
    /** Una clase llena de ese día: se anota y, al cancelar una de las que estaban, se le aparta el lugar por 30 minutos. */
    const ofrecida = async (date: string, now: Date, llenaNow = now) => {
      const cls = await makeClass(db, studio, date, '07:00');
      const [primera] = await fillClass(db, cls, llenaNow);
      const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, now);
      await cancelBooking(db, alumna(primera.studentId), { studentId: primera.studentId, bookingId: primera.bookingId }, now);
      const [e] = await db.select({ status: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, entryId));
      expect(e.status).toBe('ofrecida');
      return entryId;
    };

    it('con una oferta abierta para el 14, vence el 14 y después la puede tomar con ese paquete', async () => {
      const id = await pausa();
      const entryId = await ofrecida('2026-12-14', at9('08:00'));
      expect(await venceSiQuita(at9('08:10'))).toMatchObject({ venceSiQuita: '2026-12-14' });
      expect(await lift(id, at9('08:10'))).toEqual({ ok: true, newExpiry: '2026-12-14' });
      const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, at9('08:15'));
      expect(r.ok && r.booking.packageId).toBe(pkg);
    });

    it('una oferta a la que ya se le acabó el tiempo no cuenta', async () => {
      const id = await pausa();
      await ofrecida('2026-12-14', at9('08:00'));
      // Apartada de 8:00 a 8:30: a las 8:40 sigue «ofrecida» (el reloj no ha pasado), pero ya no aparta.
      expect(await venceSiQuita(at9('08:40'))).toMatchObject({ venceSiQuita: '2026-12-12' });
      expect(await lift(id, at9('08:40'))).toEqual({ ok: true, newExpiry: '2026-12-12' });
    });

    it('una oferta que se le cuenta a otro paquete no lo mueve: el reparto es el de la lista de espera', async () => {
      // Otro paquete (fecha fija, no en fila) que vence el 25, y uno de 3 clases que vence el 11 y es el que se pausa.
      await db.update(studentPackage).set({ startsOn: '2026-11-25', expiresOn: '2026-12-25' }).where(eq(studentPackage.id, pkg));
      const tres = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-11-11' }, NOW);
      expect((await reservar('2026-12-06', EL5)).packageId).toBe(tres);
      expect((await reservar('2026-12-07', EL5)).packageId).toBe(tres);
      const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: tres, fromDate: '2026-12-08', toDate: '2026-12-12', reason: 'viaje' }, EL5);
      await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, EL5);
      // Le queda una clase al de 3: la oferta del 14 se le cuenta a él y la del 15, al otro.
      await ofrecida('2026-12-14', at9('08:00'));
      await ofrecida('2026-12-15', at9('08:00'));
      const r = await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: p.requestId }, at9('08:10'));
      expect(r).toEqual({ ok: true, newExpiry: '2026-12-14' });
    });

    it('con un Ilimitado también: la oferta se le cuenta, vence ese día y la toma con él', async () => {
      // El de 12 ya venció: solo queda el Ilimitado, que vence el 11 y es el que se pausa.
      await db.update(studentPackage).set({ startsOn: '2026-10-01', expiresOn: '2026-10-31' }).where(eq(studentPackage.id, pkg));
      const ili = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'ilimitado', startsOn: '2026-11-11' }, NOW);
      const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: ili, fromDate: '2026-12-08', toDate: '2026-12-12', reason: 'viaje' }, EL5);
      await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, EL5);
      const entryId = await ofrecida('2026-12-14', at9('08:00'));
      expect((await loadPausas(db, sofia, at9('08:10'))).get(ili)).toMatchObject({ venceSiQuita: '2026-12-14' });
      expect(await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: p.requestId }, at9('08:10'))).toEqual({ ok: true, newExpiry: '2026-12-14' });
      const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, at9('08:15'));
      expect(r.ok && r.booking.packageId).toBe(ili);
    });

    it('si la oferta vence entre la ventana y el botón, la fecha cambió: no se quita y le dice la nueva; con la nueva, sí', async () => {
      const id = await pausa();
      await ofrecida('2026-12-14', at9('08:00'));
      expect(await venceSiQuita(at9('08:10'))).toMatchObject({ venceSiQuita: '2026-12-14' });
      // Apartada hasta las 8:30: a las 8:35 ya no cuenta.
      const quitar = (fecha: string) => liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: id, expectedExpiry: fecha }, at9('08:35'));
      expect(await quitar('2026-12-14')).toEqual({ ok: false, reason: 'fecha_cambio', newExpiry: '2026-12-12' });
      expect((await pkgOf()).expiresOn).toBe('2026-12-16');
      expect(await quitar('2026-12-12')).toEqual({ ok: true, newExpiry: '2026-12-12' });
    });

    it('una oferta que se le cuenta al de la fila detrás: el primero no regresa tanto que el de la fila deje de cubrirla', async () => {
      await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, abreDias: 60 } });
      const b = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
      const fechasB = async () => (await db.select({ s: studentPackage.startsOn, e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, b)))[0];
      const id = await pausa();
      expect(await fechasB()).toEqual({ s: '2026-12-17', e: '2027-01-16' });
      // El lugar del 15 de enero se le cuenta al de la fila (las que llenan la clase reservan con paquetes del 20 de diciembre).
      const entryId = await ofrecida('2027-01-15', at9('08:00'), at('2026-12-20', '10:00'));
      // Sin el tope el primero vencería el 12 y el de la fila iría del 13 de diciembre al 12 de enero: el 15 quedaría fuera.
      expect(await venceSiQuita(at9('08:10'))).toMatchObject({ venceSiQuita: '2026-12-15' });
      expect(await lift(id, at9('08:10'))).toEqual({ ok: true, newExpiry: '2026-12-15' });
      expect(await fechasB()).toEqual({ s: '2026-12-16', e: '2027-01-15' });
      const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, at9('08:15'));
      expect(r.ok && r.booking.packageId).toBe(b);
    });

    it('si se anota en otra lista de espera mientras la quita, vuelve a empezar con esa clase bloqueada', async () => {
      const id = await pausa();
      const otra = await makeClass(db, studio, '2026-12-14', '18:00');
      // Una lista de espera que aparece justo después de leer qué clases bloquear: su clase no quedó bloqueada.
      hook.beforeLockStudent = async (tx) => {
        await tx.insert(waitlistEntry).values({ classId: otra, studentId: sofia, createdAt: EL9, updatedAt: EL9 });
      };
      let attempts = 0;
      const counting = new Proxy(db, {
        get: (t, k) => (k === 'transaction' ? (...a: Parameters<Db['transaction']>) => (attempts++, t.transaction(...a)) : Reflect.get(t, k)),
      });
      expect(await liftFreeze(counting, alumna(sofia), { studentId: sofia, requestId: id }, EL9)).toEqual({ ok: true, newExpiry: '2026-12-12' });
      expect(attempts).toBe(2);
      // El primer intento se deshizo entero.
      expect(await db.select().from(waitlistEntry).where(eq(waitlistEntry.classId, otra))).toEqual([]);
    });
  });

  describe('la fecha que vio en la ventana (decidido por el usuario el 2026-12-04)', () => {
    const liftViendo = (requestId: string, expectedExpiry: string, now = EL9) => liftFreeze(db, alumna(sofia), { studentId: sofia, requestId, expectedExpiry }, now);

    it('si es la que queda, se quita', async () => {
      const id = await pausa();
      expect(await liftViendo(id, '2026-12-12')).toEqual({ ok: true, newExpiry: '2026-12-12' });
      expect((await pkgOf()).expiresOn).toBe('2026-12-12');
    });

    it('si cambió desde que abrió la ventana (reservó en otra pestaña), no se quita nada y le dice la nueva', async () => {
      const id = await pausa();
      expect(await venceSiQuita(EL9)).toMatchObject({ venceSiQuita: '2026-12-12' });
      await reservar('2026-12-14', at('2026-12-09', '09:00'));
      expect(await liftViendo(id, '2026-12-12')).toEqual({ ok: false, reason: 'fecha_cambio', newExpiry: '2026-12-14' });
      expect(await reqOf(id)).toMatchObject({ status: 'aceptada', fromDate: '2026-12-08', toDate: '2026-12-12', liftedAt: null });
      expect((await pkgOf()).expiresOn).toBe('2026-12-16');
      // Confirma otra vez con la fecha nueva: ahora sí.
      expect(await liftViendo(id, '2026-12-14')).toEqual({ ok: true, newExpiry: '2026-12-14' });
    });
  });
});
