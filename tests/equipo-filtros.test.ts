import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, setting, student, studentPackage } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { cuentasFiltros, datosDeFiltros } from '@/lib/equipo/filtros-datos';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
const NOW = at('2026-12-07', '12:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});

const filaDe = async (id: string) => (await db.select({ id: student.id, createdAt: student.createdAt }).from(student).where(eq(student.id, id)))[0];

/** Una alumna con un paquete de 12 que empezó el 1 de octubre y vence el 1 de enero (dada de alta el 1 de septiembre). */
async function conPaqueteLargo(nombre: string) {
  const id = await makeStudent(db, nombre);
  await db.update(student).set({ createdAt: at('2026-09-01', '07:00') }).where(eq(student.id, id));
  await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12', startsOn: '2026-10-01' }, at('2026-10-01', '07:00'));
  await db.update(studentPackage).set({ expiresOn: '2027-01-01' }).where(eq(studentPackage.studentId, id));
  return id;
}

/** Reserva esa clase (el día antes) y le pone ese estado ('reservada' la deja como está). */
async function reservaCon(id: string, dia: string, estado: 'tomada' | 'falta' | 'reservada') {
  const c = await makeClass(db, studio, dia, '08:00');
  const r = await book(db, alumna(id), { studentId: id, classId: c }, at(dia, '07:30'));
  if (estado !== 'reservada') await db.update(booking).set({ status: estado }).where(eq(booking.id, r.bookingId));
}

/** Una alumna que tomó una clase ese día con un paquete de ese tipo (dado ese mismo día). */
async function conClaseTomada(nombre: string, typeKey: string, dia: string) {
  const id = await makeStudent(db, nombre);
  await db.update(student).set({ createdAt: at(dia, '07:00') }).where(eq(student.id, id));
  await grantPackage(db, SISTEMA, { studentId: id, typeKey }, at(dia, '07:00'));
  const cls = await makeClass(db, studio, dia, '08:00');
  const r = await book(db, alumna(id), { studentId: id, classId: cls }, at(dia, '07:30'));
  await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, r.bookingId));
  return id;
}

describe('los datos de los filtros, en una sola tanda', () => {
  it('última clase, reserva por venir, muestra tomada y otro paquete', async () => {
    const muestra = await conClaseTomada('Muestra', 'muestra', '2026-11-20');
    const vieja = await conClaseTomada('Vieja', '12', '2026-11-01');
    const conReserva = await makeStudent(db, 'Con reserva');
    await grantPackage(db, SISTEMA, { studentId: conReserva, typeKey: '12' }, NOW);
    const manana = await makeClass(db, studio, '2026-12-08', '08:00');
    await book(db, alumna(conReserva), { studentId: conReserva, classId: manana }, NOW);
    const ids = [muestra, vieja, conReserva];
    const rows = await db.select({ id: student.id, createdAt: student.createdAt }).from(student);
    const datos = await datosDeFiltros(db, rows.filter((r) => ids.includes(r.id)), NOW);
    expect(datos.get(muestra)).toMatchObject({ ultimaClase: '2026-11-20', muestraTomada: '2026-11-20', otroPaquete: false, reservaPorVenir: false });
    expect(datos.get(vieja)).toMatchObject({ ultimaClase: '2026-11-01', muestraTomada: null, otroPaquete: true });
    expect(datos.get(conReserva)).toMatchObject({ ultimaClase: null, reservaPorVenir: true, otroPaquete: true });
  });

  it('una clase cancelada no es su última clase ni su reserva por venir', async () => {
    const id = await conClaseTomada('Cancelada', '12', '2026-11-30');
    const manana = await makeClass(db, studio, '2026-12-08', '08:00');
    await book(db, alumna(id), { studentId: id, classId: manana }, NOW);
    expect((await datosDeFiltros(db, [await filaDe(id)], NOW)).get(id)).toMatchObject({ ultimaClase: '2026-11-30', reservaPorVenir: true });
    // Se cancelan las dos clases sin tocar las reservas: las dos siguen `tomada` y `reservada`, pero ya no cuentan.
    await db.update(classSession).set({ status: 'cancelada' });
    expect((await datosDeFiltros(db, [await filaDe(id)], NOW)).get(id)).toMatchObject({ ultimaClase: null, reservaPorVenir: false });
  });

  it('una falta no es su última clase; una reservada que ya pasó sin marcar, sí', async () => {
    const falta = await conPaqueteLargo('Falta');
    await reservaCon(falta, '2026-10-02', 'tomada');
    await reservaCon(falta, '2026-11-30', 'falta');
    const sinMarcar = await conPaqueteLargo('Sin marcar');
    await reservaCon(sinMarcar, '2026-11-29', 'reservada');
    const datos = await datosDeFiltros(db, [await filaDe(falta), await filaDe(sinMarcar)], NOW);
    expect(datos.get(falta)).toMatchObject({ ultimaClase: '2026-10-02', reservaPorVenir: false });
    expect(datos.get(sinMarcar)).toMatchObject({ ultimaClase: '2026-11-29', reservaPorVenir: false });
  });

  it('la fila de verdad: al acabarse el de 3, el de 12 guarda el día en que empezó y «Sin venir» cuenta desde ahí', async () => {
    const id = await makeStudent(db, 'Fila');
    await db.update(student).set({ createdAt: at('2026-09-01', '07:00') }).where(eq(student.id, id));
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '3' }, at('2026-11-01', '07:00'));
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-11-01', '07:05')); // espera en fila (al 2 de diciembre)
    await reservaCon(id, '2026-11-02', 'tomada');
    await reservaCon(id, '2026-11-03', 'tomada');
    // La tercera se reserva el 18 para el 19 y se le acaba el de 3: `book` → `acomodarFila` adelanta el de 12 al 18. Faltó.
    const c = await makeClass(db, studio, '2026-11-19', '08:00');
    const r = await book(db, alumna(id), { studentId: id, classId: c }, at('2026-11-18', '09:00'));
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, r.bookingId));
    const d = (await datosDeFiltros(db, [await filaDe(id)], NOW)).get(id)!;
    expect(d.pkgs.find((p) => p.followsId !== null)).toMatchObject({ classes: 12, startsOn: '2026-11-18' });
    expect(d.ultimaClase).toBe('2026-11-03');
    const e = await makeEquipo(db, 'duena');
    // Desde el 18 van 19 días: con 30 no sale (desde su última clase serían 34).
    expect(await cuentasFiltros(db, e, NOW)).toMatchObject({ todas: 1, sin_venir: 0 });
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, sinVenirDias: 7 } });
    expect((await listaAlumnas(db, e, { filtro: 'sin_venir', q: '' }, NOW)).alumnas.map((a) => a.sena)).toEqual([{ tipo: 'sin_venir', dias: 19 }]);
  });
});

describe('la cuenta por filtro', () => {
  it('cuenta igual que la lista sin búsqueda, y usa los días de las reglas', async () => {
    await conClaseTomada('Muestra', 'muestra', '2026-11-20');
    await conClaseTomada('Vieja', '12', '2026-11-01');
    const e = await makeEquipo(db, 'duena');
    const cuentas = await cuentasFiltros(db, e, NOW);
    expect({ ...cuentas, no_han_vuelto: 0 }).toEqual((await listaAlumnas(db, e, { filtro: 'todas', q: '' }, NOW)).cuentas);
    // «Muestra» se dio de alta el 20 de noviembre, a 17 días: con nuevaDias 30 ya cuenta como nueva.
    expect(cuentas).toMatchObject({ todas: 2, solo_muestra: 1, sin_venir: 0, nuevas: 1 });
    // «Vieja» tomó su clase el 1 de noviembre con un paquete de 30 días que vence el 1 de diciembre: ya no le sirve.
    await db
      .insert(setting)
      .values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, nuevaDias: 90 } })
      .onConflictDoUpdate({ target: setting.key, set: { value: { ...DEFAULT_BOOKING_RULES, nuevaDias: 90 } } });
    expect(await cuentasFiltros(db, e, NOW)).toMatchObject({ nuevas: 2 });
  });

  it('con las tres alumnas de la prueba con Postgres real (tests/pg/filtros.pg.test.ts), la misma cuenta', async () => {
    await conClaseTomada('Muestra', 'muestra', '2026-11-20');
    await conClaseTomada('Vieja', '12', '2026-11-01');
    const conReserva = await makeStudent(db, 'Con reserva');
    await db.update(student).set({ createdAt: NOW }).where(eq(student.id, conReserva));
    await grantPackage(db, SISTEMA, { studentId: conReserva, typeKey: '12' }, NOW);
    await book(db, alumna(conReserva), { studentId: conReserva, classId: await makeClass(db, studio, '2026-12-08', '08:00') }, NOW);
    const e = await makeEquipo(db, 'duena');
    expect(await cuentasFiltros(db, e, NOW)).toEqual({ todas: 3, sin_clases: 2, vencen_pronto: 0, sin_venir: 0, solo_muestra: 1, en_pausa: 0, nuevas: 2 });
  });

  it('«Sin venir» con datos de verdad: con paquete, sin reserva y 66 días desde su última clase (la falta no cuenta)', async () => {
    const id = await conPaqueteLargo('Falta');
    await reservaCon(id, '2026-10-02', 'tomada');
    await reservaCon(id, '2026-11-30', 'falta');
    const e = await makeEquipo(db, 'duena');
    expect(await cuentasFiltros(db, e, NOW)).toMatchObject({ todas: 1, sin_venir: 1 });
    const lista = await listaAlumnas(db, e, { filtro: 'sin_venir', q: '' }, NOW);
    expect(lista.alumnas.map((a) => [a.id, a.sena])).toEqual([[id, { tipo: 'sin_venir', dias: 66 }]]);
  });

  it('una alumna dada de baja no entra en ninguna cuenta', async () => {
    await makeStudent(db, 'Activa');
    const baja = await makeStudent(db, 'Baja');
    await db.update(student).set({ active: false }).where(eq(student.id, baja));
    const e = await makeEquipo(db, 'duena');
    expect(await cuentasFiltros(db, e, NOW)).toMatchObject({ todas: 1, sin_clases: 1 });
  });

  it('con búsqueda, la lista cuenta solo a las halladas; cuentasFiltros, a todas', async () => {
    await makeStudent(db, 'Ana');
    await makeStudent(db, 'Bea');
    const e = await makeEquipo(db, 'duena');
    expect((await listaAlumnas(db, e, { filtro: 'todas', q: 'Ana' }, NOW)).cuentas.todas).toBe(1);
    expect((await cuentasFiltros(db, e, NOW)).todas).toBe(2);
  });

  it('pide «Ver las alumnas»', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(cuentasFiltros(db, coach, NOW)).rejects.toThrow();
  });

  it('la lista filtra por los filtros nuevos', async () => {
    const muestra = await conClaseTomada('Muestra', 'muestra', '2026-11-20');
    const e = await makeEquipo(db, 'duena');
    const r = await listaAlumnas(db, e, { filtro: 'solo_muestra', q: '' }, NOW);
    expect(r.alumnas.map((a) => a.id)).toEqual([muestra]);
    expect(r.alumnas[0].sena).toEqual({ tipo: 'solo_muestra' });
  });
});
