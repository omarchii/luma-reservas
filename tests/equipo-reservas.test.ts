import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, creditMovement, student } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { buscarAlumnas, cancelarPorAlumna, cambiarPorAlumna, paraEquipo, reservarPorAlumna } from '@/lib/equipo/reservas';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
let ana: string;
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez' }).where(eq(student.id, ana));
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
});

describe('reservar por una alumna', () => {
  it('Recepción la busca por nombre o apellido, sin acentos, y reserva; el movimiento dice que fue el equipo', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await buscarAlumnas(db, recepcion, 'perez')).map((a) => a.id)).toEqual([ana]);
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    expect(r.reformerNumber).toBeGreaterThan(0);
    const [m] = (await db.select().from(creditMovement)).filter((x) => x.reason === 'reserva');
    expect(m).toMatchObject({ actorKind: 'equipo', actorId: recepcion.id });
  });

  it('la búsqueda no distingue mayúsculas ni acentos, escapa % y _, pide 2 letras y solo trae alumnas activas', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await buscarAlumnas(db, recepcion, 'PÉREZ')).map((a) => a.id)).toEqual([ana]);
    expect((await buscarAlumnas(db, recepcion, 'ana pér')).map((a) => a.id)).toEqual([ana]);
    expect(await buscarAlumnas(db, recepcion, '%%')).toEqual([]);
    expect(await buscarAlumnas(db, recepcion, '__')).toEqual([]);
    expect(await buscarAlumnas(db, recepcion, 'a')).toEqual([]);
    const [fila] = await buscarAlumnas(db, recepcion, 'ana');
    expect(Object.keys(fila).sort()).toEqual(['email', 'id', 'lastName', 'name', 'phone']);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    expect(await buscarAlumnas(db, recepcion, 'ana')).toEqual([]);
  });

  it('trae hasta 20', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    for (let i = 0; i < 22; i++) await makeStudent(db, `Mariana ${i}`);
    expect(await buscarAlumnas(db, recepcion, 'mariana')).toHaveLength(20);
  });

  it('cancela tarde con la regla de siempre, y cambia de clase', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW);
    const r2 = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    expect((await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r2.bookingId, expected: 'tarde' }, at('2026-11-25', '05:00'))).kind).toBe('tarde');
  });

  it('si la pantalla dijo «a tiempo» y ya es tarde, no cancela', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    await expect(cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'a_tiempo' }, at('2026-11-25', '05:00'))).rejects.toThrow('sí se usa de su paquete');
  });

  it('sin el permiso, ni buscar ni reservar, ni cambiar ni cancelar', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(buscarAlumnas(db, coach, 'ana')).rejects.toThrow('No tienes permiso');
    await expect(reservarPorAlumna(db, coach, { studentId: ana, classId: cls }, NOW)).rejects.toThrow('No tienes permiso');
    await expect(cambiarPorAlumna(db, coach, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW)).rejects.toThrow('No tienes permiso');
    await expect(cancelarPorAlumna(db, coach, { studentId: ana, bookingId: r.bookingId, expected: 'a_tiempo' }, NOW)).rejects.toThrow('No tienes permiso');
  });
});

describe('con la reserva o la alumna equivocada', () => {
  const estado = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

  it('cancelar o cambiar con la reserva de otra alumna: «No encontramos esa reserva.» y la de ella sigue en pie', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const deBea = await reservarPorAlumna(db, recepcion, { studentId: bea, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: deBea.bookingId, expected: 'a_tiempo' }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: deBea.bookingId, toClassId: otra }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    expect(await estado(deBea.bookingId)).toBe('reservada');
  });

  it('una alumna inactiva o un id que no es uuid: «No encontramos a esa alumna.»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(reservarPorAlumna(db, recepcion, { studentId: 'no-es-uuid', classId: cls }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    await expect(cancelarPorAlumna(db, recepcion, { studentId: 'x', bookingId: 'y', expected: 'a_tiempo' }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    expect(await db.select().from(booking)).toEqual([]);
  });

  it('cancelar con «tarde» cuando aún es a tiempo: a tiempo, y la clase regresa', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    expect((await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'tarde' }, NOW)).kind).toBe('a_tiempo');
    expect(await estado(r.bookingId)).toBe('cancelada');
    const ms = (await db.select().from(creditMovement)).filter((m) => m.bookingId === r.bookingId);
    expect(ms.reduce((n, m) => n + m.delta, 0)).toBe(0);
  });
});

describe('la búsqueda', () => {
  it('encuentra por correo y «pena» encuentra a «Peña»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await db.update(student).set({ email: 'ana.luz@correo.mx', lastName: 'Peña' }).where(eq(student.id, ana));
    expect((await buscarAlumnas(db, recepcion, 'luz@CORREO')).map((a) => a.id)).toEqual([ana]);
    expect((await buscarAlumnas(db, recepcion, 'pena')).map((a) => a.id)).toEqual([ana]);
  });
});

describe('los mensajes le hablan al equipo de la alumna', () => {
  it('ya tiene lugar, no le quedan clases y ya es tarde para cancelar o cambiar', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    await expect(reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW)).rejects.toThrow('Ya tiene lugar en esta clase.');
    await expect(cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: cls }, NOW)).rejects.toThrow('Elige una clase distinta a la que ya tiene.');
    const tarde = at('2026-11-25', '05:00');
    await expect(cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'a_tiempo' }, tarde)).rejects.toThrow('Ya es tarde: si la cancelas, la clase sí se usa de su paquete.');
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, tarde)).rejects.toThrow(/^Faltan menos de \d+ horas para su clase, así que ya no se puede cambiar\.$/);
    const bea = await makeStudent(db, 'Bea');
    await expect(reservarPorAlumna(db, recepcion, { studentId: bea, classId: cls }, NOW)).rejects.toThrow('No le quedan clases para este día.');
  });

  it('la tabla: cada texto de la alumna tiene el suyo para el equipo, y lo demás pasa igual', () => {
    expect(paraEquipo('No encontramos tu cuenta.')).toBe('No encontramos a esa alumna.');
    expect(paraEquipo('Ese día ya tienes tu clase del Ilimitado.')).toBe('Ese día ya tiene su clase del Ilimitado.');
    expect(paraEquipo('Ese día ya tienes tus 2 clases del Ilimitado.')).toBe('Ese día ya tiene sus 2 clases del Ilimitado.');
    expect(paraEquipo('Esa clase queda fuera de tu paquete: vence antes de ese día.')).toBe('Esa clase queda fuera de su paquete: vence antes de ese día.');
    expect(paraEquipo('Esa clase queda fuera de tus paquetes. Elige otra fecha.')).toBe('Esa clase queda fuera de sus paquetes. Elige otra fecha.');
    expect(paraEquipo('Esta clase está llena.')).toBe('Esta clase está llena.');
  });
});
