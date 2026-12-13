// tests/equipo-ficha.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, diaAbierto, packageType, setting, student, studentHealth } from '@/db/schema';
import { withdrawHealth } from '@/lib/alumna/health';
import { coachViews } from '@/lib/alumna/horario';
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
import { paquetesParaVender } from '@/lib/equipo/para-vender';
import { ajustarPaquete } from '@/lib/equipo/saldo';
import { memoryStorage } from '@/lib/photos/storage';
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
    // Le quedaban 9 (12 menos la tomada, la perdida y la reservada): se le vencieron 9 (Ajustar, grupo F, 2026-12-12).
    expect(v.paquete).toMatchObject({ vencido: true, quedan: 0, vencieron: 9 });
    expect(v.paquete!.circulos.some((c) => c.estado === 'queda')).toBe(false);
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, DIO);
    const i = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), bea, NOW);
    expect(i.paquete).toMatchObject({ classes: null, quedan: null, circulos: [] });
    // Vigente o Ilimitado: sin `vencieron`.
    expect(i.paquete).not.toHaveProperty('vencieron');
    expect((await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW)).paquete).not.toHaveProperty('vencieron');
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
  it('su último día ya cuenta como vencido para devolver (caso 3 del dinero, 2026-12-12), aunque la ficha lo enseñe vigente', async () => {
    const ultimo = at('2026-12-23', '10:00'); // vence el 23
    const r = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, ultimo);
    expect(r.paquete).toMatchObject({ vencido: false, expiresOn: '2026-12-23' });
    // Y dice que vence hoy (caso 12 del dinero, 2026-12-12): la hoja lo dice en presente.
    expect(r.clases.pasadas.find((c) => c.bookingId === perdida)).toMatchObject({ paqueteVencido: true, paqueteVenceHoy: true, puedeDevolver: false });
    const g = await fichaAlumna(db, await makeEquipo(db, 'duena'), ana, ultimo);
    expect(g.clases.pasadas.find((c) => c.bookingId === perdida)).toMatchObject({ paqueteVencido: true, paqueteVenceHoy: true, puedeDevolver: true });
    // Ya vencido de antes, o vigente: no.
    expect((await fichaAlumna(db, await makeEquipo(db, 'duena'), ana, at('2027-01-05', '10:00'))).clases.pasadas.find((c) => c.bookingId === perdida)).toMatchObject({ paqueteVenceHoy: false });
    expect((await fichaAlumna(db, await makeEquipo(db, 'duena'), ana, NOW)).clases.pasadas.find((c) => c.bookingId === perdida)).toMatchObject({ paqueteVenceHoy: false });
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

describe('«Alumna desde marzo · 24 clases» (decidido tras la comparación de Fable, 2026-12-11)', () => {
  it('`clasesTomadas` cuenta sus reservas tomadas, de todos sus paquetes, como Tu camino (`status = tomada`)', async () => {
    const e = await makeEquipo(db, 'recepcion');
    // De arriba: una tomada, una falta y una reservada.
    expect((await fichaAlumna(db, e, ana, NOW)).clasesTomadas).toBe(1);
    // Con otro paquete más, otra tomada y una cancelada tarde: suma solo la tomada.
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, DIO);
    const [c4, c5] = [await makeClass(db, studio, '2026-11-24', '18:00'), await makeClass(db, studio, '2026-11-25', '18:00')];
    const otra = (await book(db, SISTEMA, { studentId: ana, classId: c4 }, DIO)).bookingId;
    const tarde = (await book(db, SISTEMA, { studentId: ana, classId: c5 }, DIO)).bookingId;
    await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, otra));
    await db.update(booking).set({ status: 'cancelada_tarde' }).where(eq(booking.id, tarde));
    expect((await fichaAlumna(db, e, ana, NOW)).clasesTomadas).toBe(2);
    // Las de otra alumna no cuentan; sin ninguna, 0.
    const bea = await makeStudent(db, 'Bea');
    expect((await fichaAlumna(db, e, bea, NOW)).clasesTomadas).toBe(0);
  });
});

describe('lo que suma el plan de Alumnas (tarea 1)', () => {
  it('cada clase trae su lugar (`reformerId`, el de la reserva, y su número), en las próximas y en las pasadas', async () => {
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW);
    const lugar = new Map(
      (await db.select({ id: booking.id, rf: booking.reformerId }).from(booking).where(eq(booking.studentId, ana))).map((b) => [b.id, b.rf]),
    );
    const todas = [...f.clases.proximas, ...f.clases.pasadas];
    expect(todas.map((c) => c.bookingId).sort()).toEqual([tomada, perdida, reservada].sort());
    // `booking.reformer_id` es NOT NULL: toda reserva trae su lugar (el tipo admite null por `PasosCambiarla.deClase`).
    for (const c of todas) {
      expect(c.reformerId).toBe(lugar.get(c.bookingId));
      expect(c.reformerNumber).toBe(studio.reformers.find((r) => r.id === c.reformerId)!.number);
    }
  });

  it('cada clase trae a su coach con su foto (`coachVista`), la misma que dan las demás lecturas del panel; `coach` sigue siendo su nombre', async () => {
    const storage = memoryStorage();
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), ana, NOW, { storage });
    const [suCoach] = await coachViews(db, [studio.coachId], storage);
    const todas = [...f.clases.proximas, ...f.clases.pasadas];
    expect(todas).toHaveLength(3);
    for (const c of todas) {
      expect(c.coachVista).toEqual(suCoach);
      expect(c.coach).toBe(suCoach.name);
    }
  });

  it('cada clase dice si se reservó con un Ilimitado (`delIlimitado`, la misma regla que niega «Devolver»)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    // La falta de Ana es de su paquete de 12: con clases.
    const a = await fichaAlumna(db, gerencia, ana, NOW);
    expect(a.clases.pasadas.find((c) => c.bookingId === perdida)).toMatchObject({ delIlimitado: false, puedeDevolver: true });
    // Bea faltó a una clase de su Ilimitado: ni Gerencia la devuelve.
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, DIO);
    const suya = (await book(db, SISTEMA, { studentId: bea, classId: await makeClass(db, studio, '2026-11-25', '18:00') }, DIO)).bookingId;
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, suya));
    const b = await fichaAlumna(db, gerencia, bea, NOW);
    expect(b.clases.pasadas.find((c) => c.bookingId === suya)).toMatchObject({ delIlimitado: true, puedeDevolver: false });
  });

  it('cada paquete por empezar trae cuántas le quedan (`quedan`, su saldo): tras ajustarlo, el número nuevo; el Ilimitado, null', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const tres = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3', startsOn: '2026-12-10' }, NOW);
    const libre = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'ilimitado', startsOn: '2026-12-20' }, NOW);
    const quedan = async () => (await fichaAlumna(db, gerencia, ana, NOW)).porEmpezar.map((p) => [p.id, p.classes, p.quedan]);
    expect(await quedan()).toEqual([[tres, 3, 3], [libre, null, null]]);
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId: tres, quedan: 1, motivo: 'otro' }, NOW);
    expect(await quedan()).toEqual([[tres, 3, 1], [libre, null, null]]);
  });

  it('uno por empezar con una clase reservada en su primer día trae esa reservada en sus círculos (no es un ajuste)', async () => {
    const eva = await makeStudent(db, 'Eva');
    const doce = await grantPackage(db, SISTEMA, { studentId: eva, typeKey: '12', startsOn: '2026-11-29' }, NOW);
    const r = await book(db, SISTEMA, { studentId: eva, classId: await makeClass(db, studio, '2026-11-29', '08:00') }, NOW);
    const f = await fichaAlumna(db, await makeEquipo(db, 'recepcion'), eva, NOW);
    expect(f.paquete).toBeNull();
    expect(f.porEmpezar).toHaveLength(1);
    expect(f.porEmpezar[0]).toMatchObject({ id: doce, classes: 12, quedan: 11 });
    expect(f.porEmpezar[0].circulos[0]).toEqual({ estado: 'reservada', bookingId: r.bookingId });
    expect(f.porEmpezar[0].circulos.slice(1)).toEqual(Array(11).fill({ estado: 'queda' }));
  });

  it('trae `hoy`, las reglas que usa «Reservarle» y los días abiertos antes que pasan de hoy + `abreDias`, como `MisClases`', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const f = await fichaAlumna(db, recepcion, ana, NOW);
    expect(f.hoy).toBe('2026-11-26');
    expect(f.reglas).toEqual({ abreDias: DEFAULT_BOOKING_RULES.abreDias, ilimitadoPorDia: DEFAULT_BOOKING_RULES.ilimitadoPorDia });
    expect(f.abiertos).toEqual([]);
    // Con otras reglas y días abiertos (D-35): solo los que pasan de hoy + `abreDias`, en orden; el de la ventana no.
    const reglas = { ...DEFAULT_BOOKING_RULES, abreDias: 3, ilimitadoPorDia: 2 };
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: reglas }).onConflictDoUpdate({ target: setting.key, set: { value: reglas } });
    await db.insert(diaAbierto).values(['2026-12-10', '2026-11-28', '2026-12-03'].map((localDate) => ({ localDate })));
    const g = await fichaAlumna(db, recepcion, ana, NOW);
    expect(g.reglas).toEqual({ abreDias: 3, ilimitadoPorDia: 2 });
    expect(g.abiertos).toEqual(['2026-12-03', '2026-12-10']);
  });

  it('con «salud.ver_todas» la salud siempre viene, con `contesto`: si contestó y su permiso sigue en pie; sin el permiso, null', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const salud = async (id: string) => (await fichaAlumna(db, gerencia, id, NOW)).salud;
    const NADA = { lesion: null, embarazo: false, emergencia: null };
    // No ha contestado (saltó Conócete): sin fila de salud.
    const bea = await makeStudent(db, 'Bea');
    expect(await salud(bea)).toEqual({ ...NADA, contesto: false });
    expect((await fichaAlumna(db, await makeEquipo(db, 'recepcion'), bea, NOW)).salud).toBeNull();
    // Contestó que nada, con su permiso: «Nada, según lo que contestó».
    const caro = await makeStudent(db, 'Caro');
    await db.insert(studentHealth).values({ studentId: caro, hasInjury: false, injury: '', pregnant: false, emergencyName: '', emergencyPhone: '', consentAt: new Date(), consentVersion: '1' });
    expect(await salud(caro)).toEqual({ ...NADA, contesto: true });
    // Con algo que enseñar, como antes (la de Ana: lesión, sin embarazo, a quién llamar).
    const luis = { nombre: 'Luis', telefono: '998 000 0000' };
    expect(await salud(ana)).toEqual({ lesion: 'Rodilla', embarazo: false, emergencia: luis, contesto: true });
    // Retiró su permiso: ya no se ve la lesión ni cuenta como contestado; el contacto se queda (decisión 7).
    await withdrawHealth(db, ana, NOW);
    expect(await salud(ana)).toEqual({ ...NADA, emergencia: luis, contesto: false });
  });

  it('`contesto` pide las dos respuestas (lesión y embarazo); con una sola, false, pero lo que sí contestó que hay que cuidar se sigue viendo', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const contestando = async (name: string, r: { hasInjury: boolean | null; injury?: string; pregnant: boolean | null }) => {
      const id = await makeStudent(db, name);
      await db.insert(studentHealth).values({ studentId: id, injury: '', emergencyName: '', emergencyPhone: '', consentAt: new Date(), consentVersion: '1', ...r });
      return (await fichaAlumna(db, gerencia, id, NOW)).salud;
    };
    const NADA = { lesion: null, embarazo: false, emergencia: null };
    expect(await contestando('Dani', { hasInjury: false, pregnant: null })).toEqual({ ...NADA, contesto: false });
    expect(await contestando('Eli', { hasInjury: null, pregnant: false })).toEqual({ ...NADA, contesto: false });
    expect(await contestando('Fer', { hasInjury: false, pregnant: false })).toEqual({ ...NADA, contesto: true });
    // De seguridad: aunque falte la otra respuesta, la lesión y el embarazo no se dejan de ver.
    expect(await contestando('Gil', { hasInjury: true, injury: 'Hombro', pregnant: null })).toEqual({ ...NADA, lesion: 'Hombro', contesto: false });
    expect(await contestando('Hebe', { hasInjury: null, pregnant: true })).toEqual({ ...NADA, embarazo: true, contesto: false });
  });

  it('lo que se le puede vender es lo de `paquetesParaVender` (una sola regla), con y sin permisos y con la muestra tomada', async () => {
    const quienes = [await makeEquipo(db, 'recepcion'), await makeEquipo(db, 'duena'), await makeEquipo(db, 'recepcion', { permissions: ['alumnas.ver'] })];
    const igual = async () => {
      for (const e of quienes) expect((await fichaAlumna(db, e, ana, NOW)).paquetesParaVender).toEqual((await paquetesParaVender(db, e, ana)).paquetes);
    };
    await igual();
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    await igual();
    expect((await fichaAlumna(db, quienes[2], ana, NOW)).paquetesParaVender).toEqual([]);
  });
});
