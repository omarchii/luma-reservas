import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { setting, student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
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
  await db.update(student).set({ lastName: 'Pérez', phone: '+52 998 111 5530', createdAt: at('2026-01-01', '10:00') }).where(eq(student.id, ana));
  await db.update(student).set({ createdAt: at('2026-01-01', '10:00') }).where(eq(student.id, bea));
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
  const c = await makeClass(db, studio, '2026-11-25', '08:00');
  await book(db, SISTEMA, { studentId: ana, classId: c }, NOW);
});

describe('Alumnas, la lista', () => {
  it('cada renglón: quedan, de, vence y su próxima clase; la seña; las cuentas por filtro', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW);
    expect(r.cuentas).toEqual({ todas: 2, sin_clases: 1, vencen_pronto: 0, sin_venir: 0, no_han_vuelto: 0, solo_muestra: 0, en_pausa: 0, nuevas: 0 });
    const a = r.alumnas.find((x) => x.id === ana)!;
    expect(a).toMatchObject({ name: 'Ana', lastName: 'Pérez', phone: '+52 998 111 5530', quedan: 11, de: 12, vence: '2026-12-23', sena: null });
    expect(a.proxima).toMatchObject({ localDate: '2026-11-25', time: '08:00' });
    expect(r.alumnas.find((x) => x.id === bea)).toMatchObject({ quedan: 0, sena: { tipo: 'sin_clases' }, proxima: null });
    expect((await listaAlumnas(db, recepcion, { filtro: 'sin_clases', q: '' }, NOW)).alumnas.map((x) => x.id)).toEqual([bea]);
  });
  it('busca por nombre sin acentos o por teléfono; una dada de baja no sale; la coach no entra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'PEREZ' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '111 55' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    await db.update(student).set({ active: false }).where(eq(student.id, bea));
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW)).cuentas.todas).toBe(1);
    await expect(listaAlumnas(db, await makeEquipo(db, 'coach'), { filtro: 'todas', q: '' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
  it('«Reservar por una alumna» también la encuentra por teléfono', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await buscarAlumnas(db, recepcion, '9981115')).map((x) => x.id)).toEqual([ana]);
  });
  it('con letras o «@» no busca por los dígitos del teléfono (en la lista ni al reservar)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    // «bea1115@…» trae «1115», que está en el teléfono de Ana: no por eso sale Ana.
    await db.update(student).set({ email: 'bea1115@prueba.mx' }).where(eq(student.id, bea));
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'bea1115' }, NOW)).alumnas.map((x) => x.id)).toEqual([bea]);
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '1115@' }, NOW)).alumnas.map((x) => x.id)).toEqual([bea]);
    expect((await buscarAlumnas(db, recepcion, 'bea1115')).map((x) => x.id)).toEqual([bea]);
    expect((await buscarAlumnas(db, recepcion, '1115@')).map((x) => x.id)).toEqual([bea]);
    // Solo dígitos, espacios o signos de teléfono: sí busca por teléfono.
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '+52 998' }, NOW)).alumnas.map((x) => x.id)).toEqual([ana]);
    expect((await buscarAlumnas(db, recepcion, '(998) 111-5530')).map((x) => x.id)).toEqual([ana]);
  });
  it('los paquetes de una alumna no se cruzan con los de otra', async () => {
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '3' }, at('2026-11-20', '10:00'));
    const r = await listaAlumnas(db, await makeEquipo(db, 'recepcion'), { filtro: 'todas', q: '' }, NOW);
    expect(r.alumnas.find((x) => x.id === ana)).toMatchObject({ quedan: 11, de: 12, vence: '2026-12-23', sena: null });
    expect(r.alumnas.find((x) => x.id === bea)).toMatchObject({ quedan: 3, de: 3, vence: '2026-12-20', sena: null, proxima: null });
    expect(r.cuentas).toEqual({ todas: 2, sin_clases: 0, vencen_pronto: 0, sin_venir: 0, no_han_vuelto: 0, solo_muestra: 0, en_pausa: 0, nuevas: 0 });
  });
});

describe('lo que suma el plan de Alumnas (tarea 1)', () => {
  it('trae los días de las reglas para las frases de los filtros, también sin ninguna alumna en la lista', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW)).dias).toEqual({
      venceAvisoDias: DEFAULT_BOOKING_RULES.venceAvisoDias,
      sinVenirDias: DEFAULT_BOOKING_RULES.sinVenirDias,
      renuevaDias: DEFAULT_BOOKING_RULES.renuevaDias,
    });
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, venceAvisoDias: 3, sinVenirDias: 14, renuevaDias: 45 } });
    const nadie = await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'Zoé' }, NOW);
    expect(nadie.alumnas).toEqual([]);
    expect(nadie.dias).toEqual({ venceAvisoDias: 3, sinVenirDias: 14, renuevaDias: 45 });
  });

  it('son los mismos días con que se evaluó la seña: su paquete vence en 30 días y el aviso es de 30', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, venceAvisoDias: 30 } });
    const r = await listaAlumnas(db, await makeEquipo(db, 'recepcion'), { filtro: 'vencen_pronto', q: '' }, NOW);
    expect(r.dias.venceAvisoDias).toBe(30);
    expect(r.alumnas.map((a) => [a.id, a.sena])).toEqual([[ana, { tipo: 'vence', dias: 30 }]]);
  });
});

describe('tras la comparación de Fable (2026-12-11)', () => {
  it('dentro de un filtro, cada renglón trae la seña de ese filtro; en «Todas», la que más urge', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    // Cami: recién dada de alta y sin paquete: está en «Sin clases» y en «Nuevas».
    const cami = await makeStudent(db, 'Cami');
    await db.update(student).set({ createdAt: at('2026-11-20', '10:00') }).where(eq(student.id, cami));
    const senaEn = async (filtro: 'todas' | 'sin_clases' | 'nuevas') =>
      (await listaAlumnas(db, recepcion, { filtro, q: '' }, NOW)).alumnas.find((x) => x.id === cami)?.sena;
    expect(await senaEn('todas')).toEqual({ tipo: 'sin_clases' });
    expect(await senaEn('sin_clases')).toEqual({ tipo: 'sin_clases' });
    expect(await senaEn('nuevas')).toEqual({ tipo: 'nueva' });
  });
  it('`total`: las activas del estudio, también al buscar (las cuentas son de lo encontrado)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const todas = await listaAlumnas(db, recepcion, { filtro: 'todas', q: '' }, NOW);
    expect(todas.total).toBe(2);
    const buscando = await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'Pérez' }, NOW);
    expect([buscando.total, buscando.cuentas.todas, buscando.alumnas.length]).toEqual([2, 1, 1]);
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'Zoé' }, NOW)).total).toBe(2);
    expect((await listaAlumnas(db, recepcion, { filtro: 'sin_clases', q: '' }, NOW)).total).toBe(2);
    await db.update(student).set({ active: false }).where(eq(student.id, bea));
    expect((await listaAlumnas(db, recepcion, { filtro: 'todas', q: 'Zoé' }, NOW)).total).toBe(1);
  });
});
