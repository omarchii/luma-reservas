import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { creditMovement, student } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { buscarAlumnas, cancelarPorAlumna, cambiarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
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
    await expect(cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'a_tiempo' }, at('2026-11-25', '05:00'))).rejects.toThrow('sí se usa de tu paquete');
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
