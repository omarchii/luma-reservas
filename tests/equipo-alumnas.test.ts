import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { buscarAlumnas } from '@/lib/equipo/reservas';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
let ana: string;
let bea: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  bea = await makeStudent(db, 'Bea');
  await db.update(student).set({ lastName: 'Pérez', phone: '+52 998 214 5530', createdAt: at('2026-01-01', '10:00') }).where(eq(student.id, ana));
  await db.update(student).set({ createdAt: at('2026-01-01', '10:00') }).where(eq(student.id, bea));
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
  const c = await makeClass(db, studio, '2026-11-25', '08:00');
  await book(db, SISTEMA, { studentId: ana, classId: c }, NOW);
});

describe('Alumnas, la lista', () => {
  it('cada renglón: quedan, de, vence y su próxima clase; la seña; las cuentas por filtro', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW);
    expect(r.cuentas).toEqual({ todas: 2, sin_clases: 1, vencen_pronto: 0, sin_venir: 0, solo_muestra: 0, en_pausa: 0, nuevas: 0 });
    const a = r.alumnas.find((x) => x.id === ana)!;
    expect(a).toMatchObject({ name: 'Ana', lastName: 'Pérez', phone: '+52 998 214 5530', quedan: 11, de: 12, vence: '2026-12-23', sena: null });
    expect(a.proxima).toMatchObject({ localDate: '2026-11-25', time: '08:00' });
    expect(r.alumnas.find((x) => x.id === bea)).toMatchObject({ quedan: 0, sena: { tipo: 'sin_clases' }, proxima: null });
    expect((await listaAlumnas(db, recepcion, { filtro: 'sin_clases', q: '' }, NOW)).alumnas.map((x) => x.id)).toEqual([bea]);
  });
  it('busca por nombre sin acentos o por teléfono; una dada de baja no sale; la coach no entra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'PEREZ' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '214 55' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    await db.update(student).set({ active: false }).where(eq(student.id, bea));
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW)).cuentas.todas).toBe(1);
    await expect(listaAlumnas(db, await makeEquipo(db, 'coach'), { filtro: 'todas', q: '' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
  it('«Reservar por una alumna» también la encuentra por teléfono', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await buscarAlumnas(db, recepcion, '9982145')).map((x) => x.id)).toEqual([ana]);
  });
  it('con letras o «@» no busca por los dígitos del teléfono (en la lista ni al reservar)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    // «bea2145@…» trae «2145», que está en el teléfono de Ana: no por eso sale Ana.
    await db.update(student).set({ email: 'bea2145@prueba.mx' }).where(eq(student.id, bea));
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'bea2145' }, NOW)).alumnas.map((x) => x.id)).toEqual([bea]);
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '2145@' }, NOW)).alumnas.map((x) => x.id)).toEqual([bea]);
    expect((await buscarAlumnas(db, recepcion, 'bea2145')).map((x) => x.id)).toEqual([bea]);
    expect((await buscarAlumnas(db, recepcion, '2145@')).map((x) => x.id)).toEqual([bea]);
    // Solo dígitos, espacios o signos de teléfono: sí busca por teléfono.
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '+52 998' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    expect((await buscarAlumnas(db, recepcion, '(998) 214-5530')).map((x) => x.id)).toEqual([ana]);
  });
  it('los paquetes de una alumna no se cruzan con los de otra', async () => {
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '3' }, at('2026-11-20', '10:00'));
    const r = await listaAlumnas(db, await makeEquipo(db, 'recepcion'), { filtro: 'todas', q: '' }, NOW);
    expect(r.alumnas.find((x) => x.id === ana)).toMatchObject({ quedan: 11, de: 12, vence: '2026-12-23', sena: null });
    expect(r.alumnas.find((x) => x.id === bea)).toMatchObject({ quedan: 3, de: 3, vence: '2026-12-20', sena: null, proxima: null });
    expect(r.cuentas).toEqual({ todas: 2, sin_clases: 0, vencen_pronto: 0, sin_venir: 0, solo_muestra: 0, en_pausa: 0, nuevas: 0 });
  });
});
