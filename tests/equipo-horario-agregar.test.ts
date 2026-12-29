import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, count, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, classSession, nominaClase, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { YA_SE_DESHIZO } from '@/lib/booking/abrir-dias';
import { YA_HAY_OTRA } from '@/lib/booking/class-move';
import { YA_RESERVADA, alguienAbrio } from '@/lib/booking/clase-extra';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { YA_CAMBIA } from '@/lib/booking/horario-agregar';
import { grantPackage } from '@/lib/booking/packages';
import { studioTime } from '@/lib/booking/time';
import { abrirClaseEquipo, abrirClaseSolaEquipo } from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { agregarAlHorarioEquipo, choquesAgregarAlHorarioEquipo, deshacerAgregarAlHorarioEquipo } from '@/lib/equipo/agregar-horario';
import { cambiarCoach, cancelarClase } from '@/lib/equipo/clases';
import { SON_CUATRO, guardarHorario, leerHorario } from '@/lib/equipo/horario';
import { reservarPorAlumna } from '@/lib/equipo/reservas';
import { memoryStorage } from '@/lib/photos/storage';
import { compraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeStudent } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { LUNES, claseEn, de, semanaDePrueba, version, type Semana } from './helpers/horario';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
const mensajes: string[] = [];
const atrapa = async <T>(p: Promise<T>) => {
  try {
    return await p;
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
  expect(revisados).toBeGreaterThan(3);
});

/*
 * «Todos los lunes» (crítica 1, F2; spec §5). Hoy es el lunes 7 a las 10:00: las alumnas ven hasta el 14 y las clases están
 * armadas hasta el 21 (`semanaDePrueba`). El lunes en la tarde es de José a las 6, 7 y 8 PM.
 */
let db: Db;
let s: Semana;
let gerencia: Equipo;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  s = await semanaDePrueba(db);
  gerencia = await makeEquipo(db, 'duena');
});

const agregar = (date: string, time: string, coachId: string, e = gerencia) => atrapa(agregarAlHorarioEquipo(db, e, { date, time, coachId }, LUNES));
const deshacer = (vale: Parameters<typeof deshacerAgregarAlHorarioEquipo>[2]) => atrapa(deshacerAgregarAlHorarioEquipo(db, gerencia, vale, LUNES));
const lunesTarde = async () => (await leerHorario(db, gerencia, LUNES, { storage })).turnos.find((t) => t.weekday === 0 && t.turno === 'tarde')!;
/** Las clases en pie de esa fecha y hora. */
const aLas = (fecha: string, time: string) =>
  db.select().from(classSession).where(and(eq(classSession.localDate, fecha), eq(classSession.startsAt, at(fecha, time)), eq(classSession.status, 'programada')));
const versiones = async () => (await db.select({ n: count() }).from(scheduleVersion))[0].n;
const horas = (hs: { time: string; coachId: string }[]) => hs.map((h) => `${h.time} ${h.coachId}`);

describe('«Todos los lunes» desde la semana (F2)', () => {
  it('pide abrir clases y editar el horario', async () => {
    const sinHorario = await makeEquipo(db, 'duena', { permissions: ['clases.ver_todas', 'clases.abrir'] });
    const sinAbrir = await makeEquipo(db, 'duena', { permissions: ['clases.ver_todas', 'horario.editar'] });
    await expect(agregar('2026-12-14', '21:00', s.andy, sinHorario)).rejects.toThrow(SIN_PERMISO);
    await expect(agregar('2026-12-14', '21:00', s.andy, sinAbrir)).rejects.toThrow(SIN_PERMISO);
    await expect(choquesAgregarAlHorarioEquipo(db, sinHorario, { date: '2026-12-14', time: '21:00', coachId: s.andy }, LUNES)).rejects.toThrow(SIN_PERMISO);
  });

  it('un lunes que ya ven (el 14): clase extra ese día y el horario la suma desde el 21; el 21 ya tiene su clase', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(r).toMatchObject({ desde: '2026-12-21', choques: [] });
    const [extra] = await aLas('2026-12-14', '21:00');
    expect(extra).toMatchObject({ id: r.classId, extra: true, coachId: s.andy, durationMinutes: 50 });
    const [del21] = await aLas('2026-12-21', '21:00');
    expect(del21).toMatchObject({ extra: false, coachId: s.andy, durationMinutes: 50 });
    expect(r.deshacer).toMatchObject({ weekday: 0, turno: 'tarde', time: '21:00', desde: '2026-12-21', extra: extra.id });
    expect(r.deshacer.slots).toHaveLength(1);
    expect(del21.slotId).toBe(r.deshacer.slots[0]);
    const t = await lunesTarde();
    expect(horas(t.hoy)).toEqual([`18:00 ${s.jose}`, `19:00 ${s.jose}`, `20:00 ${s.jose}`]);
    expect(t.cambios.map((c) => [c.desde, horas(c.horas)])).toEqual([
      ['2026-12-21', [`18:00 ${s.jose}`, `19:00 ${s.jose}`, `20:00 ${s.jose}`, `21:00 ${s.andy}`]],
    ]);
    expect(r.deshacer.marca).toBe(t.marca);
    const [bitacora] = await db.select().from(auditLog).where(eq(auditLog.action, 'horario.agregar'));
    expect(bitacora.summary).toBe('Agregó al horario los lunes a las 9:00 PM con Andy desde el lun 21 dic');
  });

  it('un lunes que aún no ven (el 21): sin extra, la clase la crea el horario', async () => {
    const r = await agregar('2026-12-21', '21:00', s.andy);
    expect(r.desde).toBe('2026-12-21');
    expect(r.deshacer.extra).toBeNull();
    const [del21] = await aLas('2026-12-21', '21:00');
    expect(del21).toMatchObject({ id: r.classId, extra: false });
    expect(await aLas('2026-12-14', '21:00')).toEqual([]);
  });

  it('un cambio ya programado para después se queda y también recibe la hora', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: ['18:00', '19:00'], coachId: s.ross });
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(r.deshacer.slots).toHaveLength(2);
    const t = await lunesTarde();
    expect(t.cambios.map((c) => [c.desde, horas(c.horas)])).toEqual([
      ['2026-12-21', [`18:00 ${s.jose}`, `19:00 ${s.jose}`, `20:00 ${s.jose}`, `21:00 ${s.andy}`]],
      ['2026-12-28', [`18:00 ${s.ross}`, `19:00 ${s.ross}`, `21:00 ${s.andy}`]],
    ]);
  });

  it('si la hora se encima en un cambio de más adelante, no guarda nada', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: ['20:30'], coachId: s.ross });
    const antes = await versiones();
    await expect(agregar('2026-12-14', '21:00', s.andy)).rejects.toMatchObject({ message: YA_CAMBIA });
    expect(await versiones()).toBe(antes);
    expect(await aLas('2026-12-14', '21:00')).toEqual([]);
  });

  it('si la hora se encima con el horario de hoy (la clase de ese día se canceló), «A esa hora ya hay otra clase.» y no guarda nada', async () => {
    await cancelarClase(db, gerencia, { classId: (await claseEn(db, '2026-12-14', '20:00')).id }, LUNES);
    const antes = await versiones();
    await expect(agregar('2026-12-14', '20:00', s.andy)).rejects.toMatchObject({ message: YA_HAY_OTRA, field: undefined });
    expect(await versiones()).toBe(antes);
    expect(await aLas('2026-12-14', '20:00')).toEqual([]);
  });

  it('si el turno se cierra más adelante (una versión de después sin horas), avisa y no guarda nada', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: [], coachId: s.jose });
    const antes = await versiones();
    const marca = (await lunesTarde()).marca;
    await expect(choquesAgregarAlHorarioEquipo(db, gerencia, { date: '2026-12-14', time: '21:00', coachId: s.andy }, LUNES)).rejects.toMatchObject({ message: YA_CAMBIA });
    await expect(agregar('2026-12-14', '21:00', s.andy)).rejects.toMatchObject({ message: YA_CAMBIA });
    expect(await versiones()).toBe(antes);
    expect((await lunesTarde()).marca).toBe(marca);
    expect(await aLas('2026-12-14', '21:00')).toEqual([]);
  });

  it('una quinta coach en el turno: «Son cuatro…» y no guarda nada', async () => {
    const [vero] = await db.insert(teamMember).values({ name: 'Vero', role: 'Instructora', kind: 'instructora', sortOrder: 7 }).returning({ id: teamMember.id });
    const v = await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: ['18:00'], coachId: s.jose });
    await db.insert(scheduleSlot).values([
      { versionId: v, weekday: 0, startTime: '19:00', coachId: s.ross, durationMinutes: 50 },
      { versionId: v, weekday: 0, startTime: '20:00', coachId: s.studio.coachId, durationMinutes: 50 },
      { versionId: v, weekday: 0, startTime: '21:00', coachId: s.andy, durationMinutes: 50 },
    ]);
    await expect(agregar('2026-12-14', '17:00', vero.id)).rejects.toMatchObject({ message: SON_CUATRO });
    expect(await aLas('2026-12-14', '17:00')).toEqual([]);
  });

  it('choques: los lunes ya armados con una clase a esa hora se quedan como están; la vista previa lo dice antes', async () => {
    // Armado hasta el 28 (hoy sigue siendo el 7): el 21 y el 28 ya existen y las alumnas aún no los ven.
    await generateSessionsIfDue(db, at('2026-12-14', '10:00'));
    await abrirClaseEquipo(db, gerencia, { date: '2026-12-28', time: '21:00', coachId: s.ross }, LUNES);
    const previa = await choquesAgregarAlHorarioEquipo(db, gerencia, { date: '2026-12-14', time: '21:00', coachId: s.andy }, LUNES);
    expect(previa).toEqual({ desde: '2026-12-21', choques: ['2026-12-28'], impide: null });
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(r.choques).toEqual(['2026-12-28']);
    // La del 28 es la que ya estaba, con Ross: no se encima otra.
    expect((await aLas('2026-12-28', '21:00')).map((c) => c.coachId)).toEqual([s.ross]);
    expect((await aLas('2026-12-21', '21:00')).map((c) => c.coachId)).toEqual([s.andy]);
  });

  it('choques en dos fechas', async () => {
    await generateSessionsIfDue(db, at('2026-12-14', '10:00'));
    for (const date of ['2026-12-21', '2026-12-28']) await abrirClaseEquipo(db, gerencia, { date, time: '21:00', coachId: s.ross }, LUNES);
    expect((await choquesAgregarAlHorarioEquipo(db, gerencia, { date: '2026-12-14', time: '21:00', coachId: s.andy }, LUNES)).choques).toEqual(['2026-12-21', '2026-12-28']);
    expect((await agregar('2026-12-14', '21:00', s.andy)).choques).toEqual(['2026-12-21', '2026-12-28']);
  });

  it('si en un lunes ya armado quedaría encimada, la vista previa lo dice y no se guarda', async () => {
    // Una extra de 4:00 a 5:30 PM el 21: la de las 5:00 PM se encimaría.
    await abrirClaseEquipo(db, gerencia, { date: '2026-12-21', time: '16:00', coachId: s.ross, durationMinutes: 90 }, LUNES);
    const previa = await choquesAgregarAlHorarioEquipo(db, gerencia, { date: '2026-12-14', time: '17:00', coachId: s.andy }, LUNES);
    expect(previa.impide).toMatch(/^El lun 21 dic quedarían encimadas la clase de las 4:00 PM y la de las 5:00 PM\./);
    await expect(agregar('2026-12-14', '17:00', s.andy)).rejects.toMatchObject({ message: previa.impide });
    expect(await aLas('2026-12-14', '17:00')).toEqual([]);
  });

  it('la misma hora dos veces: la segunda lee «Alguien acaba de agregar…»', async () => {
    await agregar('2026-12-14', '21:00', s.andy);
    await expect(agregar('2026-12-14', '21:00', s.andy)).rejects.toMatchObject({ message: alguienAbrio('21:00'), field: 'time' });
  });
});

describe('su «Deshacer»', () => {
  it('regresa el horario como estaba y quita las clases que nacieron de él', async () => {
    const antes = await lunesTarde();
    const nVersiones = await versiones();
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(await deshacer(r.deshacer)).toEqual({ desde: '2026-12-21' });
    const despues = await lunesTarde();
    expect(despues.marca).toBe(antes.marca);
    expect(await versiones()).toBe(nVersiones);
    expect(await aLas('2026-12-14', '21:00')).toEqual([]);
    // Ninguna cancelada a esa hora: se borran, como la extra de «Solo esta semana».
    expect(await db.select().from(classSession).where(eq(classSession.startsAt, at('2026-12-21', '21:00')))).toEqual([]);
    // Las otras del 21 siguen con un renglón del horario.
    const del21 = await db.select().from(classSession).where(eq(classSession.localDate, '2026-12-21'));
    expect(del21.filter((c) => studioTime(c.startsAt) >= '18:00').every((c) => c.slotId !== null)).toBe(true);
    const [bitacora] = await db.select().from(auditLog).where(eq(auditLog.action, 'horario.agregar_deshacer'));
    expect(bitacora.summary).toBe('Deshizo la clase de los lunes a las 9:00 PM desde el lun 21 dic');
  });

  it('con un cambio ya programado después, también se lo quita a ese cambio y lo deja como estaba', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: ['18:00', '19:00'], coachId: s.ross });
    const antes = (await lunesTarde()).marca;
    const r = await agregar('2026-12-14', '21:00', s.andy);
    await deshacer(r.deshacer);
    expect((await lunesTarde()).marca).toBe(antes);
  });

  it('con la seña de suplencia quitada en la extra y en una del horario, también se deshace', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    for (const fecha of ['2026-12-14', '2026-12-21']) {
      const [cls] = await aLas(fecha, '21:00');
      await cambiarCoach(db, gerencia, { classId: cls.id, coachId: s.ross }, LUNES);
      await db.insert(nominaClase).values({ claseId: cls.id, coachId: s.ross, tipo: 'suplencia', por: 'Ana', porId: 'u1', createdAt: LUNES });
    }
    await deshacer(r.deshacer);
    for (const fecha of ['2026-12-14', '2026-12-21']) expect(await aLas(fecha, '21:00')).toEqual([]);
    expect(await db.select().from(nominaClase)).toEqual([]);
  });

  it('si alguien ya reservó una de esas clases, no deshace nada', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, LUNES);
    await reservarPorAlumna(db, gerencia, { studentId: ana, classId: (await claseEn(db, '2026-12-21', '21:00')).id }, LUNES);
    const marca = (await lunesTarde()).marca;
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: YA_RESERVADA });
    expect((await lunesTarde()).marca).toBe(marca);
    expect(await aLas('2026-12-14', '21:00')).toHaveLength(1);
  });

  // 3b-1: el lugar apartado y la venta en línea llevan su llave a la clase (`restrict`). Como «Deshacer» de una extra
  // (pregunta 6 del plan del 3b): frena con «Alguien ya la reservó…»; sin el freno, la base lanzaba 23503 sin traducir.
  it('si alguien está pagando en línea una de esas clases (un lugar apartado), no deshace nada', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    const ana = await makeStudent(db, 'Ana');
    await compraDePrueba(db, { studentId: ana, now: LUNES, classId: (await claseEn(db, '2026-12-21', '21:00')).id, reformerId: s.studio.reformers[0].id });
    const marca = (await lunesTarde()).marca;
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: YA_RESERVADA });
    expect((await lunesTarde()).marca).toBe(marca);
    expect(await aLas('2026-12-14', '21:00')).toHaveLength(1);
  });

  it('ni si una venta en línea pidió una de esas clases, aunque ya no tenga lugar apartado', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    const ana = await makeStudent(db, 'Ana');
    await compraDePrueba(db, { studentId: ana, now: LUNES, classId: (await claseEn(db, '2026-12-21', '21:00')).id, status: 'vencida', pendiente: null });
    const marca = (await lunesTarde()).marca;
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: YA_RESERVADA });
    expect((await lunesTarde()).marca).toBe(marca);
    expect(await aLas('2026-12-21', '21:00')).toHaveLength(1);
  });

  it('si alguien abrió sola una de esas clases, no deshace nada: «Alguien cambió esto mientras lo veías.» (crítica 1, F1)', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    const del21 = (await claseEn(db, '2026-12-21', '21:00')).id;
    await abrirClaseSolaEquipo(db, gerencia, { classId: del21 }, LUNES);
    const marca = (await lunesTarde()).marca;
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: MIENTRAS_LO_VEIAS });
    expect((await lunesTarde()).marca).toBe(marca);
    expect(await aLas('2026-12-14', '21:00')).toHaveLength(1);
    expect((await aLas('2026-12-21', '21:00')).map((c) => [c.id, c.abiertaSolaAt])).toEqual([[del21, LUNES]]);
  });

  it('si Ajustes cambió el turno mientras tanto: «Alguien cambió esto mientras lo veías.»', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    const t = await lunesTarde();
    await guardarHorario(db, gerencia, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: de(s.ross, ['18:00']), marca: t.marca }, LUNES);
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: MIENTRAS_LO_VEIAS });
  });

  it('un vale con otra extra (de otro día o de otra hora) o con otra versión no hace nada', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    const { classId: delMiercoles } = await abrirClaseEquipo(db, gerencia, { date: '2026-12-09', time: '21:00', coachId: s.ross }, LUNES);
    const { classId: deOtraHora } = await abrirClaseEquipo(db, gerencia, { date: '2026-12-14', time: '17:00', coachId: s.ross }, LUNES);
    for (const extra of [delMiercoles, deOtraHora]) {
      await expect(deshacer({ ...r.deshacer, extra })).rejects.toMatchObject({ message: MIENTRAS_LO_VEIAS });
    }
    await expect(deshacer({ ...r.deshacer, version: randomUUID() })).rejects.toMatchObject({ message: MIENTRAS_LO_VEIAS });
    expect(await aLas('2026-12-09', '21:00')).toHaveLength(1);
    expect(await aLas('2026-12-14', '17:00')).toHaveLength(1);
    expect(await aLas('2026-12-14', '21:00')).toHaveLength(1);
    expect(await aLas('2026-12-21', '21:00')).toHaveLength(1);
  });

  it('con la extra ya cancelada (y una reserva), «Esta clase ya estaba cancelada.», como «Deshacer» de una extra', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, LUNES);
    await reservarPorAlumna(db, gerencia, { studentId: ana, classId: r.deshacer.extra! }, LUNES);
    await cancelarClase(db, gerencia, { classId: r.deshacer.extra! }, LUNES);
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: 'Esta clase ya estaba cancelada.' });
    expect(await aLas('2026-12-21', '21:00')).toHaveLength(1);
  });

  it('un vale cambiado no hace nada; dos veces, «Eso ya se deshizo.»', async () => {
    const r = await agregar('2026-12-14', '21:00', s.andy);
    await expect(deshacer({ ...r.deshacer, time: '20:00' })).rejects.toMatchObject({ message: MIENTRAS_LO_VEIAS });
    await expect(deshacer({ ...r.deshacer, desde: '2026-12-28' })).rejects.toMatchObject({ message: MIENTRAS_LO_VEIAS });
    await deshacer(r.deshacer);
    await expect(deshacer(r.deshacer)).rejects.toMatchObject({ message: YA_SE_DESHIZO });
  });
});
