// tests/equipo-ficha.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, packageType, setting, student, studentHealth } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { moveClass } from '@/lib/booking/class-move';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { addDays } from '@/lib/booking/time';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { PASADAS_MAX, fichaAlumna } from '@/lib/equipo/ficha';
import { guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { ajustarPaquete } from '@/lib/equipo/saldo';
import { createTestDb, makeMember } from './helpers/db';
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
  it('su seña es la misma que da la lista para esa alumna (una sola definición, spec del panel, parte 2, sección 4)', async () => {
    const muestra = await makeStudent(db, 'Muestra');
    await grantPackage(db, SISTEMA, { studentId: muestra, typeKey: 'muestra' }, DIO);
    const c = await makeClass(db, studio, '2026-11-24', '10:00');
    const r = await book(db, SISTEMA, { studentId: muestra, classId: c }, DIO);
    await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, r.bookingId));
    const e = await makeEquipo(db, 'recepcion');
    const lista = await listaAlumnas(db, e, { filtro: 'todas', q: '' }, NOW);
    const senaEnLista = (id: string) => lista.alumnas.find((a) => a.id === id)!.sena;
    expect(senaEnLista(muestra)).toEqual({ tipo: 'solo_muestra' });
    expect(senaEnLista(ana)).not.toBeNull();
    for (const id of [ana, muestra]) expect((await fichaAlumna(db, e, id, NOW)).sena).toEqual(senaEnLista(id));
  });

  it('su paquete en círculos: tomada, perdida (se toca para devolver), reservada y las que le quedan', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(f.paquete).toMatchObject({ name: '12 clases', classes: 12, quedan: 9, vencido: false });
    expect(f.paquete!.circulos.map((c) => c.estado)).toEqual(['tomada', 'perdida', 'reservada', ...Array(9).fill('queda')]);
    // C15: el círculo de la perdida trae su `puedeDevolver` (también cuando la clase queda fuera de las 20 pasadas: abajo).
    expect(f.paquete!.circulos[1]).toEqual({ estado: 'perdida', bookingId: perdida, puedeDevolver: true });
    expect(f.clases.proximas.map((c) => c.bookingId)).toEqual([reservada]);
    expect(f.clases.pasadas.map((c) => [c.bookingId, c.puedeDevolver])).toEqual([[perdida, true], [tomada, false]]);
    expect(f.clases.proximas[0].puedeCambiar).toBe(true);
  });
  it('C14: con menos de las horas de cancelar, ya no ofrece «Cambiarla»', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, at('2026-11-28', '04:00')); // 4 horas antes; la regla pide 6
    expect(f.clases.proximas[0].puedeCambiar).toBe(false);
  });
  it('marcada como que llegó, aunque todavía sea a tiempo: «Cambiarla» solo si el estudio movió esa clase (como `moveBooking`, 2026-12-08)', async () => {
    const reglas = { ...DEFAULT_BOOKING_RULES, cancelarHoras: 0 };
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: reglas }).onConflictDoUpdate({ target: setting.key, set: { value: reglas } });
    const [{ classId }] = await db.select({ classId: booking.classId }).from(booking).where(eq(booking.id, reservada));
    const equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach', permissions: [] })).id } as const;
    const recepcion = await makeEquipo(db, 'recepcion');
    const cambia = async (h: string) => (await fichaAlumna(db, recepcion, ana, at('2026-11-28', h))).clases.proximas[0].puedeCambiar;
    expect(await cambia('07:39')).toBe(true);
    await markAttendance(db, equipo, { bookingId: reservada, mark: 'llego' }, at('2026-11-28', '07:40'));
    expect(await cambia('07:45')).toBe(false);
    await moveClass(db, SISTEMA, { classId, time: '09:00' }, at('2026-11-28', '07:50'));
    await markAttendance(db, equipo, { bookingId: reservada, mark: 'llego' }, at('2026-11-28', '08:40'));
    expect(await cambia('08:45')).toBe(true);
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
  it('con el paquete vencido, devolver pide «Devolver con el paquete vencido»: Recepción no, Gerencia sí (como devolverClase)', async () => {
    const tarde = at('2027-01-05', '10:00');
    const r = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, tarde);
    const enR = r.clases.pasadas.find((c) => c.bookingId === perdida)!;
    expect(enR).toMatchObject({ paqueteVencido: true, puedeDevolver: false });
    expect(r.paquete!.circulos[1]).toEqual({ estado: 'perdida', bookingId: perdida, puedeDevolver: false });
    const g = await fichaAlumna(db, await makeEquipo(db, 'duena'), ana, tarde);
    expect(g.clases.pasadas.find((c) => c.bookingId === perdida)).toMatchObject({ paqueteVencido: true, puedeDevolver: true });
    expect(g.paquete!.circulos[1]).toEqual({ estado: 'perdida', bookingId: perdida, puedeDevolver: true });
    // Vigente: no hace falta el permiso del vencido.
    const v = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(v.clases.pasadas.find((c) => c.bookingId === perdida)).toMatchObject({ paqueteVencido: false, puedeDevolver: true });
  });
  it('más de 20 pasadas: «Sus clases» corta en PASADAS_MAX (las más recientes) y el círculo de la perdida vieja sigue ahí', async () => {
    await db.insert(packageType).values({ key: 'treinta', name: '30 clases', priceCents: 400000, classes: 30, validityDays: 60, sortOrder: 5 });
    const cata = await makeStudent(db, 'Cata');
    await grantPackage(db, SISTEMA, { studentId: cata, typeKey: 'treinta' }, at('2026-12-01', '10:00'));
    const ids: string[] = [];
    for (let i = 0; i < 22; i++) {
      const dia = addDays('2026-12-02', i);
      const cls = await makeClass(db, studio, dia, '08:00');
      ids.push((await book(db, SISTEMA, { studentId: cata, classId: cls }, at(addDays(dia, -1), '10:00'))).bookingId);
    }
    await db.update(booking).set({ status: 'tomada' }).where(inArray(booking.id, ids.slice(1)));
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, ids[0]));
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), cata, at('2026-12-28', '10:00'));
    expect(f.clases.proximas).toEqual([]);
    expect(f.clases.pasadas.map((c) => c.bookingId)).toEqual(ids.slice(-PASADAS_MAX).reverse());
    expect(f.paquete!.circulos.filter((c) => c.estado !== 'queda')).toHaveLength(22);
    expect(f.paquete!.circulos[0]).toEqual({ estado: 'perdida', bookingId: ids[0], puedeDevolver: true });
    expect(f.paquete!.quedan).toBe(8);
  });
  it('el paquete que espera en fila sale aparte; la muestra ya tomada sale apagada', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(f.enFila).toHaveLength(1);
    expect(f.enFila[0]).toMatchObject({ name: '3 clases', classes: 3 });
    expect(f.enFila[0].startsOn > '2026-11-26').toBe(true);
    expect(f.paquete!.name).toBe('12 clases');
    const dani = await makeStudent(db, 'Dani');
    await grantPackage(db, SISTEMA, { studentId: dani, typeKey: 'muestra' }, NOW);
    const d = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), dani, NOW);
    expect(d.paquetesParaVender.map((p) => [p.key, p.yaLaTomo])).toEqual([['muestra', true], ['12', false], ['3', false], ['ilimitado', false]]);
  });
  it('«en fila» es lo mismo que para ajustar (`enFila`): uno dado con su fecha de inicio no espera en fila y sale aparte', async () => {
    const fijo = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3', startsOn: '2026-12-10' }, NOW);
    const fila = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    expect(f.enFila.map((p) => p.id)).toEqual([fila]);
    expect(f.porEmpezar.map((p) => p.id)).toEqual([fijo]);
    expect(f.porEmpezar[0]).toMatchObject({ name: '3 clases', classes: 3, startsOn: '2026-12-10' });
    const gerencia = await makeEquipo(db, 'duena');
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: fila, quedan: 1, motivo: 'otro' }, NOW)).rejects.toThrow('Ese paquete todavía espera en fila');
    await expect(ajustarPaquete(db, gerencia, { studentId: ana, packageId: fijo, quedan: 1, motivo: 'otro' }, NOW)).resolves.toBeDefined();
  });
  it('la coach no entra; una dada de baja o que no existe: «No encontramos a esa alumna.»', async () => {
    await expect(fichaAlumna(db, await makeEquipo(db, 'coach'), ana, NOW)).rejects.toThrow(SIN_PERMISO);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW)).rejects.toThrow('No encontramos a esa alumna.');
  });
});
