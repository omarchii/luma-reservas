// tests/reportes-fin-de-paquete.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, creditMovement, packageType, studentPackage } from '@/db/schema';
import { anularPaqueteTx } from '@/lib/booking/anular';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { runBookingTick } from '@/lib/booking/clock';
import { inBookingTx, lockStudentRow } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { ajustarPaquete, devolverClase, deshacerCambio } from '@/lib/equipo/saldo';
import { finDePaquete, leerPaquetesFin, sinLoDeshecho, type PaqueteFin } from '@/lib/reportes/fin-de-paquete';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

/*
 * Cuándo se acabó un paquete (spec de reportes, §7.1; prueba 5 de §11).
 * La hora de un movimiento la pone la base (`created_at`) y no se puede cambiar después: el reloj de la prueba se mueve
 * con cada paso y PGlite, que vive en este proceso, lo sigue (lo comprueba la primera prueba con base).
 */

const base: PaqueteFin = {
  id: 'p', studentId: 'a', typeId: 't', name: '8 clases', classes: 8, startsOn: '2026-01-20', expiresOn: '2026-03-21', createdAt: at('2026-01-20', '10:00'),
  saldo: 0, porVenir: false, ultimaGastada: null, movimientos: [],
};
const quita = (delta: number, dia: string) => ({ delta, reason: 'ajuste', note: null, dia });

describe('finDePaquete, la cuenta', () => {
  const HOY = '2026-03-15';
  it('con una reserva por venir no se ha acabado: ni con saldo 0, ni vencido, ni Ilimitado', () => {
    expect(finDePaquete({ ...base, porVenir: true, ultimaGastada: '2026-03-01' }, HOY)).toBeNull();
    expect(finDePaquete({ ...base, porVenir: true, saldo: 2, expiresOn: '2026-03-14' }, HOY)).toBeNull();
    expect(finDePaquete({ ...base, porVenir: true, classes: null, expiresOn: '2026-03-14' }, HOY)).toBeNull();
  });
  it('con saldo 0, lo más reciente entre su última clase y lo último que se le quitó; sumar no cuenta', () => {
    expect(finDePaquete({ ...base, ultimaGastada: '2026-03-01' }, HOY)).toBe('2026-03-01');
    expect(finDePaquete({ ...base, ultimaGastada: '2026-02-03', movimientos: [quita(-5, '2026-03-10')] }, HOY)).toBe('2026-03-10');
    expect(finDePaquete({ ...base, ultimaGastada: '2026-03-12', movimientos: [quita(-5, '2026-03-10'), quita(2, '2026-03-13')] }, HOY)).toBe('2026-03-12');
    // Sin ninguna clase tomada, y sin importar el orden de las filas.
    expect(finDePaquete({ ...base, movimientos: [quita(-3, '2026-03-10'), quita(-5, '2026-02-10')] }, HOY)).toBe('2026-03-10');
  });
  it('nunca después de su vencimiento', () => {
    expect(finDePaquete({ ...base, expiresOn: '2026-03-08', movimientos: [quita(-5, '2026-03-10')] }, HOY)).toBe('2026-03-08');
  });
  it('con saldo, o Ilimitado: su vencimiento si ya pasó; su último día todavía no', () => {
    for (const p of [{ ...base, saldo: 3 }, { ...base, classes: null }]) {
      expect(finDePaquete({ ...p, expiresOn: '2026-03-14' }, HOY)).toBe('2026-03-14');
      expect(finDePaquete({ ...p, expiresOn: HOY }, HOY)).toBeNull();
      expect(finDePaquete({ ...p, startsOn: '2026-04-01', expiresOn: '2026-05-01' }, HOY)).toBeNull();
    }
  });
});

describe('sinLoDeshecho', () => {
  const mov = (delta: number, dia: string, hora: string, note = 'Corrección') => ({ delta, reason: 'ajuste', note, at: at(dia, hora) });
  const dias = (ms: { delta: number; at: Date }[]) => ms.map((m) => `${m.delta} ${studioDate(m.at)}`).sort();

  it('dos cambios iguales, uno a cada lado de la medianoche: se va el que se deshizo, en cualquier orden de filas', () => {
    // El −2 de las 23:55 se deshizo a las 00:05, y a esa misma hora alguien más le quitó otras 2 (las filas empatan).
    const filas = [mov(-2, '2026-03-10', '23:55'), mov(2, '2026-03-11', '00:05', 'Se deshizo'), mov(-2, '2026-03-11', '00:05')];
    for (const orden of [[0, 1, 2], [0, 2, 1], [2, 1, 0], [1, 2, 0], [1, 0, 2], [2, 0, 1]]) {
      expect(dias(sinLoDeshecho(orden.map((i) => filas[i]), [{ quito: 2, at: at('2026-03-10', '23:55') }]))).toEqual(['-2 2026-03-11']);
      expect(dias(sinLoDeshecho(orden.map((i) => filas[i]), [{ quito: 2, at: at('2026-03-11', '00:05') }]))).toEqual(['-2 2026-03-10']);
    }
  });
  it('la hora de la petición y la de su transacción no son la misma: se va el de la misma cantidad más cercano', () => {
    const otro = mov(-3, '2026-03-10', '10:00');
    const deshecho = { ...mov(-2, '2026-03-10', '10:00'), at: new Date(at('2026-03-10', '10:00').getTime() + 800) };
    expect(sinLoDeshecho([mov(-2, '2026-03-02', '10:00'), otro, deshecho], [{ quito: 2, at: at('2026-03-10', '10:00') }])).toEqual([mov(-2, '2026-03-02', '10:00'), otro]);
  });
  it('sin nada deshecho no quita nada; el −1 de «Deshacer» una devolución sí se va', () => {
    const fila = mov(-1, '2026-03-02', '10:00');
    expect(sinLoDeshecho([fila], [])).toEqual([fila]);
    expect(sinLoDeshecho([fila, mov(-1, '2026-03-10', '10:00', 'Se deshizo')], [])).toEqual([fila]);
  });
});

describe('con lo que de verdad escribe el panel', () => {
  let db: Db;
  let studio: Studio;
  let ana: string;
  let gerencia: Equipo;
  const DIO = at('2026-01-20', '10:00');

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: DIO });
    db = await createTestDb();
    studio = await makeStudio(db);
    // Como en los ejemplos de la spec: 8 clases que valen hasta el 21 de marzo.
    await db.insert(packageType).values({ key: '8', name: '8 clases', priceCents: 1000, classes: 8, validityDays: 60, sortOrder: 5 });
    ana = await makeStudent(db, 'Ana');
    gerencia = await makeEquipo(db, 'duena');
  });
  afterEach(() => vi.useRealTimers());

  /** Pone el reloj (el de la app y el de la base) en esa hora de Cancún. */
  const a = (dia: string, hora = '12:00') => {
    const t = at(dia, hora);
    vi.setSystemTime(t);
    return t;
  };
  const dar = (typeKey: string, dia = '2026-01-20') => grantPackage(db, SISTEMA, { studentId: ana, typeKey }, a(dia, '06:00'));
  const reservar = async (dia: string, hora = '08:00', el = addDays(dia, -1)) => {
    const classId = await makeClass(db, studio, dia, hora);
    return { classId, ...(await book(db, SISTEMA, { studentId: ana, classId }, a(el, '06:00'))) };
  };
  /** Reserva y deja que el reloj cierre la clase; con `falta`, la marca antes. */
  const toma = async (dia: string, o: { falta?: boolean } = {}) => {
    const r = await reservar(dia);
    if (o.falta) await markAttendance(db, { kind: 'equipo', id: gerencia.id }, { bookingId: r.bookingId, mark: 'falta' }, a(dia, '08:30'));
    await runBookingTick(db, a(dia, '10:00'));
    const [b] = await db.select({ status: booking.status }).from(booking).where(eq(booking.id, r.bookingId));
    expect(b.status).toBe(o.falta ? 'falta' : 'tomada');
    return r;
  };
  const quedan = (packageId: string, n: number, dia: string, hora?: string) => ajustarPaquete(db, gerencia, { studentId: ana, packageId, quedan: n, motivo: 'correccion' }, a(dia, hora));
  const devolver = (bookingId: string, dia: string, dias?: 7) => devolverClase(db, gerencia, { studentId: ana, bookingId, motivo: 'error_nuestro', ...(dias ? { dias } : {}) }, a(dia));
  const deshacer = (adjustmentId: string, dia: string, hora = '12:10') => deshacerCambio(db, gerencia, { studentId: ana, adjustmentId }, a(dia, hora));
  const leer = async (packageId: string) => {
    // La 5 no cuenta los días que se dan al devolver con el paquete vencido: aquí no se mira.
    expect((await invariantesReservas(db, ana, new Date())).filter((x) => !x.startsWith('5:'))).toEqual([]);
    return (await leerPaquetesFin(db)).find((p) => p.id === packageId)!;
  };
  const fin = async (packageId: string, hoy: string) => finDePaquete(await leer(packageId), hoy);

  it('la base sigue el reloj de la prueba (si no, nada de lo de abajo prueba días)', async () => {
    await dar('8', '2026-02-10');
    const [m] = await db.select({ at: creditMovement.createdAt }).from(creditMovement);
    expect(m.at).toEqual(at('2026-02-10', '06:00'));
  });

  it('por clases: el día de la última que gastó, sea tomada, falta o cancelada tarde', async () => {
    const p = await dar('3');
    await toma('2026-01-22');
    await toma('2026-01-24', { falta: true });
    expect(await fin(p, '2026-01-24')).toBeNull();
    const tarde = await reservar('2026-01-26');
    expect(await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: tarde.bookingId, expected: 'tarde' }, a('2026-01-26', '07:30'))).toEqual({ kind: 'tarde' });
    expect(await leer(p)).toMatchObject({ studentId: ana, name: '3 clases', classes: 3, startsOn: '2026-01-20', saldo: 0, porVenir: false, ultimaGastada: '2026-01-26', movimientos: [] });
    expect(await fin(p, '2026-01-26')).toBe('2026-01-26');
  });

  it('por fecha: con clases sin usar, el día en que venció', async () => {
    const p = await dar('8');
    await toma('2026-02-03');
    expect(await fin(p, '2026-03-21')).toBeNull();
    expect(await fin(p, '2026-03-22')).toBe('2026-03-21');
  });

  it('Ilimitado: solo por fecha, aunque su saldo sea siempre 0', async () => {
    const p = await dar('ilimitado');
    await toma('2026-01-22');
    expect(await leer(p)).toMatchObject({ classes: null, saldo: 0 });
    expect(await fin(p, '2026-02-19')).toBeNull();
    expect(await fin(p, '2026-02-20')).toBe('2026-02-19');
  });

  it('con pausa: la clase que regresó no cuenta y vence más tarde', async () => {
    const p = await dar('3');
    await toma('2026-01-22');
    await reservar('2026-01-27', '08:00', '2026-01-23');
    const { requestId } = await requestFreeze(db, alumna(ana), { studentId: ana, packageId: p, fromDate: '2026-01-26', toDate: '2026-01-30', reason: 'viaje' }, a('2026-01-23'));
    await resolveFreeze(db, SISTEMA, { requestId, accept: true }, a('2026-01-23', '13:00'));
    expect(await leer(p)).toMatchObject({ saldo: 2, porVenir: false, ultimaGastada: '2026-01-22', expiresOn: '2026-02-24' });
    expect(await fin(p, '2026-02-20')).toBeNull();
    expect(await fin(p, '2026-02-25')).toBe('2026-02-24');
  });

  it('en fila: el que espera no se ha acabado; cada clase cuenta en el paquete que la pagó', async () => {
    const p1 = await dar('3');
    const p2 = await dar('8');
    for (const d of ['2026-01-22', '2026-01-24', '2026-01-26']) await toma(d);
    expect(await fin(p1, '2026-01-26')).toBe('2026-01-26');
    expect(await fin(p2, '2026-01-26')).toBeNull();
    await toma('2026-01-28');
    expect(await leer(p1)).toMatchObject({ ultimaGastada: '2026-01-26' });
    expect(await leer(p2)).toMatchObject({ ultimaGastada: '2026-01-28', saldo: 7 });
  });

  it('una pausa pasa la reserva del de la fila al de adelante: solo cuenta donde gastó', async () => {
    // Como «el caso del usuario» de booking-pausa-fila: vence el 19 de febrero, y con la pausa el 24.
    const p1 = await dar('3');
    const p2 = await dar('3');
    const { requestId } = await requestFreeze(db, alumna(ana), { studentId: ana, packageId: p1, fromDate: '2026-02-18', toDate: '2026-02-22', reason: 'viaje' }, a('2026-01-20', '07:00'));
    const r = await reservar('2026-02-23', '08:00', '2026-02-16');
    expect(r.packageId).toBe(p2);
    await resolveFreeze(db, SISTEMA, { requestId, accept: true }, a('2026-02-16', '09:00'));
    expect(await leer(p1)).toMatchObject({ porVenir: true, saldo: 2 });
    expect(await leer(p2)).toMatchObject({ porVenir: false, saldo: 3 });
    await runBookingTick(db, a('2026-02-23', '10:00'));
    expect(await leer(p1)).toMatchObject({ porVenir: false, ultimaGastada: '2026-02-23' });
    expect(await leer(p2)).toMatchObject({ ultimaGastada: null, saldo: 3 });
  });

  it('cambiada de clase: cuenta la nueva, no la que dejó', async () => {
    const p = await dar('muestra');
    const r = await reservar('2026-01-28', '08:00', '2026-01-21');
    const otra = await makeClass(db, studio, '2026-01-26', '08:00');
    await moveBooking(db, alumna(ana), { studentId: ana, bookingId: r.bookingId, toClassId: otra }, a('2026-01-21', '07:00'));
    expect(await fin(p, '2026-01-25')).toBeNull();
    await runBookingTick(db, a('2026-01-26', '10:00'));
    expect(await fin(p, '2026-01-26')).toBe('2026-01-26');
  });

  it('ajustado a 0, y clases quitadas al devolver dinero (el ejemplo del 10 de marzo): el día en que se le quitaron', async () => {
    const p = await dar('8');
    for (const d of ['2026-01-28', '2026-01-30', '2026-02-03']) await toma(d);
    // A las 11 de la noche de Cancún en la base ya es el 11: el día es el de Cancún.
    await quedan(p, 0, '2026-03-10', '23:00');
    expect(await leer(p)).toMatchObject({ saldo: 0, ultimaGastada: '2026-02-03', movimientos: [{ delta: -5, reason: 'ajuste', note: 'Corrección', dia: '2026-03-10' }] });
    expect(await fin(p, '2026-03-15')).toBe('2026-03-10');
  });

  it('con saldo 0 y una reserva por venir, todavía no', async () => {
    const p = await dar('muestra');
    await reservar('2026-01-28', '08:00', '2026-01-21');
    expect(await leer(p)).toMatchObject({ saldo: 0, porVenir: true });
    expect(await fin(p, '2026-01-25')).toBeNull();
  });

  it('una devolución deshecha (el ejemplo del 1 de marzo): se lee como si no hubiera pasado', async () => {
    const p = await dar('8');
    const falto = await toma('2026-02-03', { falta: true });
    await quedan(p, 1, '2026-02-10');
    await toma('2026-03-01');
    const { adjustmentId } = await devolver(falto.bookingId, '2026-03-15');
    expect(await fin(p, '2026-03-15')).toBeNull();
    await deshacer(adjustmentId, '2026-03-15');
    expect(await leer(p)).toMatchObject({ saldo: 0, ultimaGastada: '2026-03-01', movimientos: [{ delta: -6, dia: '2026-02-10' }] });
    expect(await fin(p, '2026-03-15')).toBe('2026-03-01');
  });

  it('un ajuste que quitó y se deshizo no cuenta, tampoco si se deshizo ya pasada la medianoche', async () => {
    const p = await dar('8');
    const x = await quedan(p, 6, '2026-02-10');
    await deshacer(x.adjustmentId, '2026-02-10');
    const y = await quedan(p, 6, '2026-02-12', '23:55');
    await deshacer(y.adjustmentId, '2026-02-13', '00:05');
    expect((await leer(p)).movimientos).toEqual([]);
    await quedan(p, 6, '2026-02-14');
    expect((await leer(p)).movimientos).toMatchObject([{ delta: -2, dia: '2026-02-14' }]);
    await quedan(p, 0, '2026-02-16');
    expect(await fin(p, '2026-02-20')).toBe('2026-02-16');
  });

  it('una clase devuelta después: el paquete vuelve a vivir, y su fecha se recalcula', async () => {
    const p = await dar('3');
    await toma('2026-01-22');
    await toma('2026-01-24');
    const falto = await toma('2026-01-26', { falta: true });
    expect(await fin(p, '2026-01-28')).toBe('2026-01-26');
    await devolver(falto.bookingId, '2026-01-28');
    expect(await leer(p)).toMatchObject({ saldo: 1, ultimaGastada: '2026-01-24' });
    expect(await fin(p, '2026-01-28')).toBeNull();
    expect(await fin(p, '2026-02-20')).toBe('2026-02-19');
  });

  it('vencido al que se le devuelve una: las que le quedaban se le quitan ese día; deshecha, vuelve a su vencimiento', async () => {
    const p = await dar('3');
    const falto = await toma('2026-01-22', { falta: true });
    expect(await fin(p, '2026-03-02')).toBe('2026-02-19');
    const primera = await devolver(falto.bookingId, '2026-03-02', 7);
    expect(await leer(p)).toMatchObject({ saldo: 1, expiresOn: '2026-03-09', movimientos: [{ delta: -2, dia: '2026-03-02' }] });
    expect(await fin(p, '2026-03-02')).toBeNull();
    await deshacer(primera.adjustmentId, '2026-03-02');
    expect(await leer(p)).toMatchObject({ saldo: 2, expiresOn: '2026-02-19', ultimaGastada: '2026-01-22', movimientos: [] });
    expect(await fin(p, '2026-03-02')).toBe('2026-02-19');
    // Otra vez, y con esa clase se acaba: el día en que la tomó.
    await devolver(falto.bookingId, '2026-03-03', 7);
    await toma('2026-03-06');
    expect(await leer(p)).toMatchObject({ saldo: 0, ultimaGastada: '2026-03-06', movimientos: [{ delta: -2, dia: '2026-03-03' }] });
    expect(await fin(p, '2026-03-08')).toBe('2026-03-06');
  });

  it('la clase que el estudio canceló, ya perdida y devuelta, no cuenta como gastada', async () => {
    const p = await dar('3');
    await toma('2026-01-22');
    const tarde = await reservar('2026-01-26');
    await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: tarde.bookingId, expected: 'tarde' }, a('2026-01-26', '07:00'));
    expect(await leer(p)).toMatchObject({ ultimaGastada: '2026-01-26', saldo: 1 });
    await cancelClass(db, { kind: 'equipo', id: gerencia.id }, { classId: tarde.classId }, a('2026-01-26', '07:30'));
    expect(await leer(p)).toMatchObject({ ultimaGastada: '2026-01-22', saldo: 2 });
  });

  it('el anulado no entra', async () => {
    const p = await dar('8');
    const otro = await dar('muestra');
    await inBookingTx(db, async (tx) => {
      await lockStudentRow(tx, ana);
      await anularPaqueteTx(tx, { kind: 'equipo', id: gerencia.id }, { packageId: p, motivo: 'Se cobró mal' }, a('2026-01-21'));
    });
    expect((await leerPaquetesFin(db)).map((x) => x.id)).toEqual([otro]);
  });

  it('solo las alumnas pedidas; una lista enorme cabe, y una vacía no trae a nadie', async () => {
    const p = await dar('3');
    await toma('2026-01-22');
    await quedan(p, 0, '2026-01-23');
    const bea = await makeStudent(db, 'Bea');
    const deBea = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '3' }, a('2026-01-23'));
    expect((await leerPaquetesFin(db)).map((x) => x.id).sort()).toEqual([p, deBea].sort());
    expect((await leerPaquetesFin(db, [bea])).map((x) => x.id)).toEqual([deBea]);
    const [suyo, ...mas] = await leerPaquetesFin(db, [ana, ...Array.from({ length: 70_000 }, (_, i) => `nadie-${i}`)]);
    expect(mas).toEqual([]);
    expect(suyo).toEqual(await leer(p));
    expect(suyo).toMatchObject({ saldo: 0, ultimaGastada: '2026-01-22', movimientos: [{ delta: -2, dia: '2026-01-23' }] });
    expect(await leerPaquetesFin(db, [])).toEqual([]);
  });

  it('solo lee', async () => {
    const p = await dar('3');
    await toma('2026-01-22');
    const foto = async () => JSON.stringify([await db.select().from(studentPackage), await db.select().from(creditMovement), await db.select().from(booking)]);
    const antes = await foto();
    await leer(p);
    expect(await foto()).toBe(antes);
  });
});
