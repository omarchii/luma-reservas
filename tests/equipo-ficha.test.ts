// tests/equipo-ficha.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, student, studentHealth } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let ana: string;
let tomada: string;
let perdida: string;
let reservada: string;
const DIO = at('2026-11-23', '10:00');
const NOW = at('2026-11-26', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, DIO);
  const [c1, c2, c3] = [await makeClass(db, studio, '2026-11-24', '08:00'), await makeClass(db, studio, '2026-11-25', '08:00'), await makeClass(db, studio, '2026-11-28', '08:00')];
  tomada = (await book(db, SISTEMA, { studentId: ana, classId: c1 }, DIO)).bookingId;
  perdida = (await book(db, SISTEMA, { studentId: ana, classId: c2 }, DIO)).bookingId;
  reservada = (await book(db, SISTEMA, { studentId: ana, classId: c3 }, DIO)).bookingId;
  await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, tomada));
  await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, perdida));
  await db.insert(studentHealth).values({ studentId: ana, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: new Date(), consentVersion: '1' });
});

describe('la ficha', () => {
  it('su paquete en círculos: tomada, perdida (se toca para devolver), reservada y las que le quedan', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(f.paquete).toMatchObject({ name: '12 clases', classes: 12, quedan: 9, vencido: false });
    expect(f.paquete!.circulos.map((c) => c.estado)).toEqual(['tomada', 'perdida', 'reservada', ...Array(9).fill('queda')]);
    // C15: el círculo de la perdida trae su `puedeDevolver`, aunque la clase quede fuera de las 20 pasadas.
    expect(f.paquete!.circulos[1]).toEqual({ estado: 'perdida', bookingId: perdida, puedeDevolver: true });
    expect(f.clases.proximas.map((c) => c.bookingId)).toEqual([reservada]);
    expect(f.clases.pasadas.map((c) => [c.bookingId, c.puedeDevolver])).toEqual([[perdida, true], [tomada, false]]);
    expect(f.clases.proximas[0].puedeCambiar).toBe(true);
  });
  it('C14: con menos de las horas de cancelar, ya no ofrece «Cambiarla»', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, at('2026-11-28', '04:00')); // 4 horas antes; la regla pide 6
    expect(f.clases.proximas[0].puedeCambiar).toBe(false);
  });
  it('C15: vencido, sin círculos «queda» y quedan 0; Ilimitado, quedan null y sin círculos', async () => {
    const v = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, at('2027-01-05', '10:00'));
    expect(v.paquete).toMatchObject({ vencido: true, quedan: 0 });
    expect(v.paquete!.circulos.some((c) => c.estado === 'queda')).toBe(false);
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, DIO);
    const i = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), bea, NOW);
    expect(i.paquete).toMatchObject({ classes: null, quedan: null, circulos: [] });
  });
  it('Recepción: puede vender, devolver y la nota; no ajustar ni cortesía; sin salud', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(f.puede).toEqual({ reservar: true, vender: true, cortesia: false, ajustar: false, devolver: true, devolverVencido: false, nota: true, datos: true });
    expect(f.salud).toBeNull();
    expect(f.paquetesParaVender.map((p) => [p.key, p.yaLaTomo])).toEqual([['muestra', false], ['12', false], ['3', false], ['ilimitado', false]]);
  });
  it('Gerencia ve lo de salud y a quién llamar; la nota con quién la escribió', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await guardarNotaAlumna(db, gerencia, { studentId: ana, text: 'Hombro' }, NOW);
    const f = await fichaAlumna(db, gerencia, ana, NOW);
    expect(f.salud).toMatchObject({ lesion: 'Rodilla', emergencia: { nombre: 'Luis' } });
    expect(f.nota).toMatchObject({ texto: 'Hombro', por: gerencia.name });
  });
  it('la coach no entra; una dada de baja o que no existe: «No encontramos a esa alumna.»', async () => {
    await expect(fichaAlumna(db, await makeEquipo(db, 'coach'), ana, NOW)).rejects.toThrow(SIN_PERMISO);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW)).rejects.toThrow('No encontramos a esa alumna.');
  });
});
