import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, student, studentHealth, studentNote, studentPackage, teamMember } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { moveClass } from '@/lib/booking/class-move';
import { grantPackage } from '@/lib/booking/packages';
import { NO_ENCONTRADA, SIN_PERMISO } from '@/lib/equipo/acceso';
import * as alumnaClase from '@/lib/equipo/alumna-clase';
import { pasarLista } from '@/lib/equipo/lista';
import { NO_SE_CANCELO, YA_LLEGO, YA_LLEGO_CAMBIAR, cambiarPorAlumna, cancelarPorAlumna, cancelarTardeYRegresar } from '@/lib/equipo/reservas';
import { ILIMITADO } from '@/lib/equipo/saldo';
import { ponContacto } from './helpers/contacto';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `alumnaDeLaClase` se revisa («No tienes permiso…» no aplica: aquí no hay permiso propio).
const mensajes: string[] = [];
const alumnaDeLaClase = async (...a: Parameters<typeof alumnaClase.alumnaDeLaClase>) => {
  try {
    return await alumnaClase.alumnaDeLaClase(...a);
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(3); // la red sí atrapó mensajes
});

let db: Db;
let studio: Studio;
let cls: string;
let ana: string;
let reserva: string;
let numero: number;
const NOW = at('2026-11-23', '10:00');
/** La clase es el miércoles 25 a las 8:00 AM: a las 5:00 ya es tarde para cancelar (6 horas antes). */
const TARDE = at('2026-11-25', '05:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez', phone: '+52 998 111 2233' }).where(eq(student.id, ana));
  await db.insert(studentHealth).values({
    studentId: ana, hasInjury: true, injury: 'Rodilla', pregnant: false, consentAt: NOW, consentVersion: '1',
  });
  await ponContacto(db, ana, 'Luis', '998 000 0000');
  await db.insert(studentNote).values({ studentId: ana, text: 'Prefiere el reformer de la ventana' });
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
  const r = await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
  reserva = r.bookingId;
  numero = r.reformerNumber;
});

const estadoDe = async (id: string) => (await db.select({ status: booking.status }).from(booking).where(eq(booking.id, id)))[0].status;

const SALUD = { lesion: 'Rodilla', embarazo: false, emergencia: { nombre: 'Luis', telefono: '998 000 0000' } };

describe('la alumna desde la clase', () => {
  it('Gerencia ve todo: su paquete, su teléfono, su salud y la nota, y puede cancelar y abrir su ficha', async () => {
    const r = await alumnaDeLaClase(db, await makeEquipo(db, 'duena'), { classId: cls, bookingId: reserva }, NOW);
    expect(r).toEqual({
      reserva: { id: reserva, status: 'reservada', reformer: { number: numero, label: '' } },
      alumna: { id: ana, name: 'Ana', lastName: 'Pérez', image: null },
      telefono: '+52 998 111 2233',
      paquete: { name: '12 clases', classes: 12, quedan: 11, expiresOn: '2026-12-23', vencido: false },
      salud: SALUD,
      notaAlumna: 'Prefiere el reformer de la ventana',
      puede: { cancelar: 'a_tiempo', regresar: false, ficha: true },
    });
  });

  it('Recepción ve el paquete y el teléfono, no la salud', async () => {
    const r = await alumnaDeLaClase(db, await makeEquipo(db, 'recepcion'), { classId: cls, bookingId: reserva }, NOW);
    expect(r.telefono).toBe('+52 998 111 2233');
    expect(r.salud).toBeNull();
    expect(r.paquete).toMatchObject({ quedan: 11, expiresOn: '2026-12-23' });
    expect(r.notaAlumna).toBe('Prefiere el reformer de la ventana');
    expect(r.puede).toEqual({ cancelar: 'a_tiempo', regresar: false, ficha: true });
  });

  it('la coach de la clase ve su paquete y su salud, no su teléfono ni su ficha, y no cancela', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const r = await alumnaDeLaClase(db, coach, { classId: cls, bookingId: reserva }, NOW);
    expect(r.paquete).toEqual({ name: '12 clases', classes: 12, quedan: 11, expiresOn: '2026-12-23', vencido: false });
    expect(r.salud).toEqual(SALUD);
    expect(r.telefono).toBeNull();
    expect(r.notaAlumna).toBe('Prefiere el reformer de la ventana');
    expect(r.puede).toEqual({ cancelar: null, regresar: false, ficha: false });
  });

  it('el teléfono sale del permiso, no del puesto: con solo «Ver todas las clases» no hay teléfono, salud ni ficha', async () => {
    const e = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
    const r = await alumnaDeLaClase(db, e, { classId: cls, bookingId: reserva }, NOW);
    expect(r.telefono).toBeNull();
    expect(r.salud).toBeNull();
    expect(r.paquete.quedan).toBe(11);
    expect(r.puede).toEqual({ cancelar: null, regresar: false, ficha: false });
  });

  it('ya tarde: cancelar es «tarde» y, con «Devolver una clase», también puede regresarla (y el servicio lo acepta igual)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: reserva }, TARDE)).puede).toEqual({ cancelar: 'tarde', regresar: true, ficha: true });
    const sinDevolver = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'reservas.alumnas', 'alumnas.ver'] });
    expect((await alumnaDeLaClase(db, sinDevolver, { classId: cls, bookingId: reserva }, TARDE)).puede).toEqual({ cancelar: 'tarde', regresar: false, ficha: true });
    // Lo que dijo la hoja es lo que hace el servidor: sin «Devolver una clase», no; con él, sí.
    await expect(cancelarTardeYRegresar(db, sinDevolver, { studentId: ana, bookingId: reserva, motivo: 'cortesia' }, TARDE)).rejects.toThrow(SIN_PERMISO);
    expect(await estadoDe(reserva)).toBe('reservada');
    expect(await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'cortesia' }, TARDE)).toMatchObject({ kind: 'tarde' });
  });

  it('con el paquete vencido, regresarla pide también «Devolver con el paquete vencido» (como cancelarTardeYRegresar)', async () => {
    // Estado forzado: en la práctica no pasa (una reserva en pie cae dentro de su vigencia; `ajustarPaquete` lo impide).
    // Comprueba la defensa, igual que la prueba de `devolverEnTx` en equipo-cancelar-regresar.
    await db.update(studentPackage).set({ expiresOn: '2026-11-24' }).where(eq(studentPackage.studentId, ana));
    const recepcion = await alumnaDeLaClase(db, await makeEquipo(db, 'recepcion'), { classId: cls, bookingId: reserva }, TARDE);
    expect(recepcion.paquete).toMatchObject({ expiresOn: '2026-11-24', vencido: true });
    expect(recepcion.puede).toEqual({ cancelar: 'tarde', regresar: false, ficha: true });
    const duena = await makeEquipo(db, 'duena');
    const gerencia = await alumnaDeLaClase(db, duena, { classId: cls, bookingId: reserva }, TARDE);
    expect(gerencia.puede).toEqual({ cancelar: 'tarde', regresar: true, ficha: true });
    // El servidor, igual: Recepción no (y no se cancela nada); Gerencia, con días, sí.
    await expect(cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: reserva, motivo: 'error_nuestro' }, TARDE)).rejects.toThrow(
      `Su paquete ya venció. Pídele a Gerencia que se la devuelva. ${NO_SE_CANCELO}`,
    );
    expect(await estadoDe(reserva)).toBe('reservada');
    expect(await cancelarTardeYRegresar(db, duena, { studentId: ana, bookingId: reserva, motivo: 'error_nuestro', dias: 7 }, TARDE)).toMatchObject({ kind: 'tarde' });
  });

  it('si el estudio movió la clase después de que reservó, cancelar sigue siendo a tiempo', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: reserva }, at('2026-11-25', '06:30'));
    expect(r.puede).toEqual({ cancelar: 'a_tiempo', regresar: false, ficha: true });
    // El servidor la cancela como la hoja dijo: a tiempo.
    await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: reserva, expected: 'a_tiempo' }, at('2026-11-25', '06:30'));
    expect(await estadoDe(reserva)).toBe('cancelada');
  });

  it('con Ilimitado no hay cuántas le quedan ni se le regresa', async () => {
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, NOW);
    const suya = (await book(db, alumna(bea), { studentId: bea, classId: cls }, NOW)).bookingId;
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: suya }, TARDE);
    expect(r.paquete).toEqual({ name: 'Ilimitado', classes: null, quedan: null, expiresOn: '2026-12-23', vencido: false });
    expect(r.puede).toEqual({ cancelar: 'tarde', regresar: false, ficha: true });
    expect(r.salud).toBeNull();
    expect(r.notaAlumna).toBeNull();
    // El servidor, igual: regresarla no (Ilimitado); cancelarla tarde, sí.
    await expect(cancelarTardeYRegresar(db, recepcion, { studentId: bea, bookingId: suya, motivo: 'cortesia' }, TARDE)).rejects.toThrow(ILIMITADO);
    await cancelarPorAlumna(db, recepcion, { studentId: bea, bookingId: suya, expected: 'tarde' }, TARDE);
    expect(await estadoDe(suya)).toBe('cancelada_tarde');
  });

  it('marcada como que llegó antes de la hora (la lista abre antes): sigue «reservada», pero ya no se cancela ni se regresa (decisión del 2026-12-08)', async () => {
    // `markAttendance` solo la pasa a «tomada» cuando el reloj cierra la clase: antes de la hora no hay una «tomada».
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: reserva, mark: 'llego' }, at('2026-11-25', '07:45'));
    const ahora = at('2026-11-25', '07:50');
    const duena = await makeEquipo(db, 'duena');
    const r = await alumnaDeLaClase(db, duena, { classId: cls, bookingId: reserva }, ahora);
    expect(r.reserva.status).toBe('reservada');
    expect(r.puede).toEqual({ cancelar: null, regresar: false, ficha: true });
    // El servidor, igual: ni cancelarla tarde ni cancelar tarde y regresar; la reserva sigue en pie y marcada.
    await expect(cancelarPorAlumna(db, duena, { studentId: ana, bookingId: reserva, expected: 'tarde' }, ahora)).rejects.toThrow(YA_LLEGO);
    await expect(cancelarTardeYRegresar(db, duena, { studentId: ana, bookingId: reserva, motivo: 'cortesia' }, ahora)).rejects.toThrow(YA_LLEGO);
    expect(YA_LLEGO).not.toMatch(A_LA_ALUMNA);
    // Tampoco se cambia de clase por ella (el estudio no movió esta), con su texto de cambiar.
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(cambiarPorAlumna(db, duena, { studentId: ana, bookingId: reserva, toClassId: otra }, ahora)).rejects.toThrow(YA_LLEGO_CAMBIAR);
    expect(YA_LLEGO_CAMBIAR).not.toMatch(A_LA_ALUMNA);
    expect(await estadoDe(reserva)).toBe('reservada');
    expect((await db.select({ a: booking.attendance }).from(booking).where(eq(booking.id, reserva)))[0].a).toBe('llego');
  });

  it('si se desmarca la llegada, vuelve a poderse cancelar tarde y regresar (y el servidor lo acepta)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: reserva, mark: 'llego' }, at('2026-11-25', '07:45'));
    await pasarLista(db, coach, { bookingId: reserva, mark: 'sin_marcar' }, at('2026-11-25', '07:47'));
    const ahora = at('2026-11-25', '07:50');
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: reserva }, ahora)).puede).toEqual({ cancelar: 'tarde', regresar: true, ficha: true });
    expect(await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'cortesia' }, ahora)).toMatchObject({ kind: 'tarde' });
    expect(await estadoDe(reserva)).toBe('cancelada_tarde');
  });

  it('marcada como que faltó antes de la hora: se sigue pudiendo cancelar tarde (la regla nueva es solo de «llegó»)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: reserva, mark: 'falta' }, at('2026-11-25', '07:45'));
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: reserva }, at('2026-11-25', '07:50'))).puede).toEqual({ cancelar: 'tarde', regresar: true, ficha: true });
    await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: reserva, expected: 'tarde' }, at('2026-11-25', '07:50'));
    expect(await estadoDe(reserva)).toBe('cancelada_tarde');
  });

  it('ya empezada, no se cancela desde aquí', async () => {
    const r = await alumnaDeLaClase(db, await makeEquipo(db, 'duena'), { classId: cls, bookingId: reserva }, at('2026-11-25', '08:10'));
    expect(r.puede.cancelar).toBeNull();
    expect(r.puede.regresar).toBe(false);
  });

  it('una reserva de otra clase, una cancelada o un id que no es: «No encontramos esa reserva.»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const otra = await makeClass(db, studio, '2026-11-25', '18:00');
    const deOtra = (await book(db, alumna(ana), { studentId: ana, classId: otra }, NOW)).bookingId;
    await expect(alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: deOtra }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: reserva }, NOW);
    await expect(alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: reserva }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(alumnaDeLaClase(db, recepcion, { classId: cls, bookingId: 'no-es' }, NOW)).rejects.toThrow('No encontramos esa reserva.');
  });

  it('una clase que no ve (la de otra coach) o que no existe: «No encontramos esa clase.»', async () => {
    const [lia] = await db.insert(teamMember).values({ name: 'Lía', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const otraCoach = await makeEquipo(db, 'coach', { coachId: lia.id });
    await expect(alumnaDeLaClase(db, otraCoach, { classId: cls, bookingId: reserva }, NOW)).rejects.toThrow(NO_ENCONTRADA);
    await expect(alumnaDeLaClase(db, await makeEquipo(db, 'duena'), { classId: 'no-es', bookingId: reserva }, NOW)).rejects.toThrow(NO_ENCONTRADA);
    await expect(
      alumnaDeLaClase(db, await makeEquipo(db, 'duena'), { classId: '00000000-0000-4000-8000-000000000000', bookingId: reserva }, NOW),
    ).rejects.toThrow(NO_ENCONTRADA);
  });
});
