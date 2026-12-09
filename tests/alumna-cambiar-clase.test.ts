import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, reformer, setting, studentPackage } from '@/db/schema';
import { cambiarClase, loadCambio, loadCambioHecho } from '@/lib/alumna/cambiar-clase';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { moveClass } from '@/lib/booking/class-move';
import { YA_LLEGASTE_CAMBIAR } from '@/lib/booking/move';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { balanceOf } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';

/** Lunes 23 de noviembre: el horario va del 23 al 30. */
const NOW = at('2026-11-23', '10:00');
const SEMANA = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'];
let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let from: string;
let reserva: string;
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  from = await makeClass(db, studio, '2026-11-25', '18:00');
  reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: from }, NOW)).bookingId;
});

describe('qué fechas le sirven para cambiarse', () => {
  it('todo lo que ya se puede reservar y cabe en su paquete', async () => {
    expect(await loadCambio(db, sofia, reserva, NOW)).toEqual({
      bookingId: reserva,
      desde: { classId: from, date: '2026-11-25', time: '18:00', reformer: 3 },
      cerrado: null,
      fechas: SEMANA,
      fuera: {},
      fueraOtra: 'Esa clase queda fuera de tu paquete. Elige otra fecha.',
    });
  });

  it('marcada como que llegó, aunque todavía sea a tiempo: cerrado con «ya llegaste», salvo que el estudio la haya movido (como `moveBooking`)', async () => {
    const reglas = { ...DEFAULT_BOOKING_RULES, cancelarHoras: 0 };
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: reglas }).onConflictDoUpdate({ target: setting.key, set: { value: reglas } });
    const equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach', permissions: [] })).id } as const;
    expect((await loadCambio(db, sofia, reserva, at('2026-11-25', '17:39')))?.cerrado).toBeNull();
    await markAttendance(db, equipo, { bookingId: reserva, mark: 'llego' }, at('2026-11-25', '17:40'));
    expect(await loadCambio(db, sofia, reserva, at('2026-11-25', '17:45'))).toMatchObject({ cerrado: YA_LLEGASTE_CAMBIAR, fechas: [], fuera: {}, fueraOtra: '' });
    await moveClass(db, SISTEMA, { classId: from, time: '19:00' }, at('2026-11-25', '17:50'));
    await markAttendance(db, equipo, { bookingId: reserva, mark: 'llego' }, at('2026-11-25', '18:40'));
    expect((await loadCambio(db, sofia, reserva, at('2026-11-25', '18:45')))?.cerrado).toBeNull();
  });

  it('marcada como que llegó y ya tarde: el porqué es «ya llegaste», no las horas (como `moveBooking`)', async () => {
    const equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach', permissions: [] })).id } as const;
    await markAttendance(db, equipo, { bookingId: reserva, mark: 'llego' }, at('2026-11-25', '17:40'));
    expect((await loadCambio(db, sofia, reserva, at('2026-11-25', '17:45')))?.cerrado).toBe(YA_LLEGASTE_CAMBIAR);
  });

  it('sin los días de una pausa aceptada ni los que pasan de su vencimiento', async () => {
    const r = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: pkg, fromDate: '2026-11-27', toDate: '2026-11-28', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadCambio(db, sofia, reserva, NOW))?.fechas).toEqual(SEMANA.filter((d) => d !== '2026-11-27' && d !== '2026-11-28'));
    const ana = await makeStudent(db, 'Ana');
    // Vence el 26.
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);
    const b = await book(db, alumna(ana), { studentId: ana, classId: from }, NOW);
    expect((await loadCambio(db, ana, b.bookingId, NOW))?.fechas).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']);
    expect((await loadCambio(db, sofia, reserva, NOW))?.fuera).toEqual({
      '2026-11-27': 'Esa clase queda fuera de tu paquete: ese día está en pausa.',
      '2026-11-28': 'Esa clase queda fuera de tu paquete: ese día está en pausa.',
    });
    expect((await loadCambio(db, ana, b.bookingId, NOW))?.fuera['2026-11-27']).toBe('Esa clase queda fuera de tu paquete: vence antes de ese día.');
  });

  it('con el Ilimitado, sin los días en que ya tiene otra clase (el de la que deja sí)', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const b = await book(db, alumna(vero), { studentId: vero, classId: from }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: await makeClass(db, studio, '2026-11-26', '07:00') }, NOW);
    expect((await loadCambio(db, vero, b.bookingId, NOW))?.fechas).toEqual(SEMANA.filter((d) => d !== '2026-11-26'));
    expect((await loadCambio(db, vero, b.bookingId, NOW))?.fuera).toEqual({ '2026-11-26': 'Ese día ya tienes tu clase del Ilimitado.' });
  });

  it('con un paquete en fila, las fechas después del vencimiento del primero también sirven, y el cambio dice lo mismo (regla 5, cambiada el 2026-12-04)', async () => {
    const lu = await makeStudent(db, 'Lu');
    // El de 3 vence el 26 de noviembre; el de 12 espera en fila y empieza el 27.
    const tres = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '3', startsOn: '2026-10-27' }, NOW);
    const doce = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '12' }, NOW);
    const b = await book(db, alumna(lu), { studentId: lu, classId: from }, NOW);
    expect(b.packageId).toBe(tres);
    const c = await loadCambio(db, lu, b.bookingId, NOW);
    // Con dos paquetes, el texto genérico dice «tus paquetes», como `fueraDelPaquete`.
    expect(c).toMatchObject({ fechas: SEMANA, fuera: {}, fueraOtra: 'Esa clase queda fuera de tus paquetes. Elige otra fecha.' });
    const el28 = await makeClass(db, studio, '2026-11-28', '07:00');
    const r = await cambiarClase(db, lu, { bookingId: b.bookingId, toClassId: el28 }, NOW);
    expect(r).toMatchObject({ kind: 'hecho', date: '2026-11-28', ganado: null, paquete: 'siguiente' });
    expect(await balanceOf(db, tres)).toBe(3);
    expect(await balanceOf(db, doce)).toBe(11);
    expect((await db.select({ s: studentPackage.startsOn }).from(studentPackage).where(eq(studentPackage.id, doce)))[0].s).toBe('2026-11-27');
  });

  it('dentro de las 6 horas ya no se puede, y lo dice', async () => {
    expect((await loadCambio(db, sofia, reserva, at('2026-11-25', '12:01')))?.cerrado).toBe('Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.');
  });

  it('si la clase ya empezó, lo dice y no ofrece fechas', async () => {
    expect(await loadCambio(db, sofia, reserva, at('2026-11-25', '18:05'))).toMatchObject({ cerrado: 'Esta clase ya empezó.', fechas: [] });
  });

  it('si el estudio canceló la clase, nada', async () => {
    await cancelClass(db, SISTEMA, { classId: from }, NOW);
    expect(await loadCambio(db, sofia, reserva, NOW)).toBeNull();
  });

  it('una reserva que no es suya o que no existe, nada', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    expect(await loadCambio(db, mariana, reserva, NOW)).toBeNull();
    expect(await loadCambio(db, sofia, 'nada', NOW)).toBeNull();
  });
});

describe('cambiar de clase desde la app', () => {
  it('suelta una y toma la otra, sin usar otra clase', async () => {
    const to = await makeClass(db, studio, '2026-11-26', '07:00');
    const r = await cambiarClase(db, sofia, { bookingId: reserva, toClassId: to }, NOW);
    expect(r).toMatchObject({ kind: 'hecho', classId: to, date: '2026-11-26', time: '07:00', ganado: null, paquete: 'mismo' });
    expect(r.kind === 'hecho' && r.bookingId).toBeTruthy();
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si la nueva se llenó, se queda con la que tenía', async () => {
    const llena = await makeClass(db, studio, '2026-11-26', '07:00');
    const [primera] = await fillClass(db, llena, NOW);
    expect(await cambiarClase(db, sofia, { bookingId: reserva, toClassId: llena }, NOW)).toEqual({ kind: 'tomado', llena: true });
    // Aunque pida un reformer: llena es llena, no «te pasamos a otro».
    expect(await cambiarClase(db, sofia, { bookingId: reserva, toClassId: llena, reformerId: primera.reformerId }, NOW)).toEqual({ kind: 'tomado', llena: true });
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si le ganaron el reformer, se cambia con el sugerido y le dice cuál pidió (H10)', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: otra }, NOW);
    const r = await cambiarClase(db, sofia, { bookingId: reserva, toClassId: otra, reformerId: m.reformerId }, NOW);
    expect(r).toMatchObject({ kind: 'hecho', classId: otra, date: '2026-11-26', time: '08:00', ganado: m.reformerNumber, paquete: 'mismo' });
    if (r.kind !== 'hecho') throw new Error('debió cambiarse');
    expect(r.reformerNumber).not.toBe(m.reformerNumber);
    const [nueva] = await db.select({ status: booking.status, number: reformer.number }).from(booking).innerJoin(reformer, eq(reformer.id, booking.reformerId)).where(and(eq(booking.id, r.bookingId), eq(booking.studentId, sofia)));
    expect(nueva).toEqual({ status: 'reservada', number: r.reformerNumber });
    expect(await statusOf(reserva)).toBe('cancelada');
    // Cambiar no usa otra clase.
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('un reformer que no existe no es «te lo ganaron»: se queda con la que tenía', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    expect(await cambiarClase(db, sofia, { bookingId: reserva, toClassId: otra, reformerId: '00000000-0000-4000-8000-000000000000' }, NOW)).toEqual({ kind: 'tomado', llena: false });
    expect(await statusOf(reserva)).toBe('reservada');
  });

  it('solo lo suyo, y con datos que tengan sentido', async () => {
    const to = await makeClass(db, studio, '2026-11-26', '07:00');
    const mariana = await makeStudent(db, 'Mariana');
    await expect(cambiarClase(db, mariana, { bookingId: reserva, toClassId: to }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(cambiarClase(db, sofia, { bookingId: reserva }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    // Lo que diga zod le llega tal cual: siempre en español.
    const raros: [unknown, string][] = [
      [{ bookingId: reserva, toClassId: to, reformerId: null }, 'Elige un lugar.'],
      [{ bookingId: reserva, toClassId: to, reformerId: '' }, 'Elige un lugar.'],
      [undefined, 'Elige tu nueva clase.'],
      [null, 'Elige tu nueva clase.'],
    ];
    for (const [raw, msg] of raros) {
      const err = await cambiarClase(db, sofia, raw, NOW).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(UserFacingError);
      expect((err as Error).message).toBe(msg);
    }
    expect(await statusOf(reserva)).toBe('reservada');
  });
});

describe('la pantalla del lugar, ya cambiada (tarea 14)', () => {
  it('con la reserva ya movida a esa clase da la clase que dejó; si no, nada', async () => {
    const to = await makeClass(db, studio, '2026-11-26', '07:00');
    const otra = await makeClass(db, studio, '2026-11-27', '07:00');
    // Todavía en pie: no está «ya cambiada».
    expect(await loadCambioHecho(db, sofia, reserva, to)).toBeNull();
    await cambiarClase(db, sofia, { bookingId: reserva, toClassId: to }, NOW);
    expect(await loadCambioHecho(db, sofia, reserva, to)).toEqual({ classId: from, date: '2026-11-25', time: '18:00', reformer: 3 });
    // Otra clase, otra alumna o una dirección rara: nada.
    expect(await loadCambioHecho(db, sofia, reserva, otra)).toBeNull();
    expect(await loadCambioHecho(db, await makeStudent(db, 'Mariana'), reserva, to)).toBeNull();
    expect(await loadCambioHecho(db, sofia, 'nada', to)).toBeNull();
    expect(await loadCambioHecho(db, sofia, reserva, 'nada')).toBeNull();
  });

  it('si la canceló y luego reservó esa clase aparte, no cuenta como cambio', async () => {
    const to = await makeClass(db, studio, '2026-11-26', '07:00');
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: to }, at('2026-11-23', '10:05'));
    expect(await loadCambioHecho(db, sofia, reserva, to)).toBeNull();
  });

  it('si la reservó antes de dejar la otra, tampoco', async () => {
    const to = await makeClass(db, studio, '2026-11-26', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: to }, NOW);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-23', '10:05'));
    expect(await loadCambioHecho(db, sofia, reserva, to)).toBeNull();
  });
});
