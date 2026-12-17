import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer, setting, teamMember } from '@/db/schema';
import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { abrirClaseEquipo, abrirDiaEquipo } from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { cancelarClase } from '@/lib/equipo/clases';
import * as cuadro from '@/lib/equipo/cuadro-abrir';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';
import { memoryStorage } from '@/lib/photos/storage';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { at, makeClass, makeSlots, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const cuadroAbrirClase = red(cuadro.cuadroAbrirClase);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(2));

const NOW = at('2026-11-25', '10:00'); // miércoles: las alumnas ven hasta el 2 dic; el reloj ya creó hasta el 9 dic
const VIERNES = '2026-11-27';
const SIEMPRE = ['08:00', '09:00', '18:00', '19:00', '20:00'];
const storage = memoryStorage();

let db: Db;
let studio: Studio;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  await makeSlots(db, [0, 1, 2, 3, 4, 5].flatMap((weekday) => SIEMPRE.map((startTime) => ({ weekday, startTime, coachId: studio.coachId }))));
  await writeState(db, 'reservas.clases_hasta', '2026-12-09');
  gerencia = await makeEquipo(db, 'duena');
});

const leer = (fecha: string, now = NOW) => cuadroAbrirClase(db, gerencia, fecha, now, { storage });
const libres = (c: CuadroAbrir) => c.horas.filter((h) => h.libre).map((h) => h.time);
const tachadas = (c: CuadroAbrir) => c.horas.filter((h) => !h.libre).map((h) => h.time);
const deSiempre = (c: CuadroAbrir) => c.horas.filter((h) => h.deSiempre).map((h) => h.time);

describe('el cuadro «Abrir una clase» de un día (bloque 6, abrir6)', () => {
  it('las 16 horas en punto de 6:00 AM a 9:00 PM, cuáles son de siempre y cuáles están tachadas', async () => {
    await makeClass(db, studio, VIERNES, '08:00');
    await makeClass(db, studio, VIERNES, '18:30'); // tapa las 6:00 PM y las 7:00 PM
    const c = await leer(VIERNES);
    expect(c.horas.map((h) => h.time)).toEqual(HORAS_PARA_ABRIR);
    expect(deSiempre(c)).toEqual(SIEMPRE);
    expect(tachadas(c)).toEqual(['08:00', '18:00', '19:00']);
    expect(c).toMatchObject({ fecha: VIERNES, cupo: 5, loVen: true, durationMinutes: 50 });
  });

  it('lo libre se abre y lo tachado no: el cuadro y abrirClase dicen lo mismo', async () => {
    await makeClass(db, studio, VIERNES, '18:30');
    const c = await leer(VIERNES);
    expect(libres(c)).toContain('07:00');
    expect(tachadas(c)).toContain('19:00');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '07:00', coachId: studio.coachId }, NOW)).resolves.toMatchObject({ classId: expect.any(String) });
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '19:00', coachId: studio.coachId }, NOW)).rejects.toThrow('Alguien acaba de agregar una clase a las 7:00 PM. Elige otra hora.');
    expect(tachadas(await leer(VIERNES))).toContain('07:00');
  });

  it('quién da la mañana y la tarde: la coach de la primera clase en pie de cada turno; sin clase en pie, nadie', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await db.insert(teamMember).values({ name: 'Lu Pérez', role: 'Fundadora', kind: 'fundadora', sortOrder: 3 });
    await db.insert(teamMember).values({ name: 'Ya No', role: 'Instructora', kind: 'instructora', sortOrder: 4, removedAt: NOW });
    await makeClass(db, studio, VIERNES, '08:00');
    const [tarde] = await db.insert(classSession).values({ localDate: VIERNES, startsAt: at(VIERNES, '18:00'), durationMinutes: 50, coachId: ross.id }).returning({ id: classSession.id });
    const c = await leer(VIERNES);
    expect(c).toMatchObject({ manana: studio.coachId, tarde: ross.id });
    // Solo instructoras que siguen en el equipo, en su orden.
    expect(c.coaches.map((x) => x.name)).toEqual(['Gaby', 'Ross']);
    await cancelarClase(db, gerencia, { classId: tarde.id }, NOW);
    expect((await leer(VIERNES)).tarde).toBeNull();
  });

  it('sin ninguna clase en pie ese día, las coaches del horario de siempre que vale en esa fecha; con una en pie, no (2026-12-16)', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 3 }).returning({ id: teamMember.id });
    // Los viernes desde el 27: la mañana con dos coaches (vale la de la primera hora, Mary) y la tarde con Ross; desde el 4 de
    // diciembre la tarde pasa a Mary, que aún no vale el 27.
    await makeSlots(db, [
      { weekday: 4, startTime: '09:00', coachId: ross.id, desde: VIERNES },
      { weekday: 4, startTime: '08:00', coachId: mary.id, desde: VIERNES },
      { weekday: 4, startTime: '18:00', coachId: ross.id, desde: VIERNES },
      { weekday: 4, startTime: '19:00', coachId: mary.id, desde: '2026-12-04' },
    ]);
    // Antes del cambio vale el horario de antes (Gaby en los dos turnos).
    expect((await leer('2026-11-20', at('2026-11-20', '06:00'))).delHorario).toEqual({ manana: studio.coachId, tarde: studio.coachId });
    expect(await leer(VIERNES)).toMatchObject({ manana: null, tarde: null, delHorario: { manana: mary.id, tarde: ross.id } });
    expect((await leer('2026-12-04')).delHorario).toEqual({ manana: mary.id, tarde: mary.id });
    // Una clase cancelada no cuenta: sigue sin ninguna en pie.
    const cancelada = await makeClass(db, studio, VIERNES, '18:00');
    await cancelarClase(db, gerencia, { classId: cancelada }, NOW);
    expect((await leer(VIERNES)).delHorario).toEqual({ manana: mary.id, tarde: ross.id });
    // Con una clase en pie, manda la clase y el horario no se mira.
    await makeClass(db, studio, VIERNES, '08:00');
    expect(await leer(VIERNES)).toMatchObject({ manana: studio.coachId, tarde: null, delHorario: null });
  });

  it('del horario de siempre, solo una coach que sigue entre las coaches; el domingo sin horario, nadie', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await makeSlots(db, [{ weekday: 4, startTime: '18:00', coachId: ross.id, desde: VIERNES }]);
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, ross.id));
    expect((await leer(VIERNES)).delHorario).toEqual({ manana: studio.coachId, tarde: null });
    expect((await leer('2026-11-29')).delHorario).toEqual({ manana: null, tarde: null });
    // El domingo con una clase: la de esa clase.
    await makeClass(db, studio, '2026-11-29', '11:00');
    expect(await leer('2026-11-29')).toMatchObject({ manana: studio.coachId, tarde: null, delHorario: null });
  });

  it('del horario de siempre, si la coach de la primera hora del turno ya no está, la de la siguiente hora que sigue', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 3 }).returning({ id: teamMember.id });
    await makeSlots(db, [
      { weekday: 4, startTime: '18:00', coachId: ross.id, desde: VIERNES },
      { weekday: 4, startTime: '19:00', coachId: mary.id, desde: VIERNES },
    ]);
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, ross.id));
    expect((await leer(VIERNES)).delHorario?.tarde).toBe(mary.id);
  });

  it('el corte de las 2:00 PM: una clase a la 1:00 PM es de la mañana y una a las 2:00 PM, de la tarde', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await db.insert(classSession).values({ localDate: VIERNES, startsAt: at(VIERNES, '13:00'), durationMinutes: 50, coachId: ross.id });
    await makeClass(db, studio, VIERNES, '14:00');
    expect(await leer(VIERNES)).toMatchObject({ manana: ross.id, tarde: studio.coachId });
  });

  it('quien da el turno ya no está entre las coaches (dada de baja o ya no es instructora): nadie, para no preseleccionarla', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 3 }).returning({ id: teamMember.id });
    await db.insert(classSession).values({ localDate: VIERNES, startsAt: at(VIERNES, '08:00'), durationMinutes: 50, coachId: ross.id });
    await db.insert(classSession).values({ localDate: VIERNES, startsAt: at(VIERNES, '18:00'), durationMinutes: 50, coachId: mary.id });
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, ross.id));
    await db.update(teamMember).set({ kind: 'fundadora' }).where(eq(teamMember.id, mary.id));
    const c = await leer(VIERNES);
    expect(c.coaches.map((x) => x.id)).toEqual([studio.coachId]);
    expect(c).toMatchObject({ manana: null, tarde: null });
  });

  it('las coaches con el mismo orden salen siempre igual: por nombre', async () => {
    for (const name of ['Zoe', 'Ana', 'Mia']) await db.insert(teamMember).values({ name, role: 'Instructora', kind: 'instructora', sortOrder: 2 });
    expect((await leer(VIERNES)).coaches.map((x) => x.name)).toEqual(['Gaby', 'Ana', 'Mia', 'Zoe']);
  });

  it('el domingo sin horario de siempre: «De siempre» son las de toda la semana; el cupo, los reformers en uso', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    const c = await leer('2026-11-29');
    expect(deSiempre(c)).toEqual(SIEMPRE);
    expect(libres(c)).toEqual(HORAS_PARA_ABRIR);
    expect(c).toMatchObject({ cupo: 4, manana: null, tarde: null });
  });

  it('hoy, tachadas también las que ya no se pueden reservar (antes de ahora + cierraMinutos)', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    expect(libres(await leer('2026-11-25', at('2026-11-25', '17:30')))).toEqual(['19:00', '20:00', '21:00']);
  });

  it('cada tachada dice por qué, para la tira (bloque 8): «ya pasó» (también si ya cerró su reserva) o «ya hay clase»', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    await makeClass(db, studio, '2026-11-25', '20:00');
    const c = await leer('2026-11-25', at('2026-11-25', '17:30'));
    const porque = Object.fromEntries(c.horas.map((h) => [h.time, h.porque]));
    expect(porque).toMatchObject({ '06:00': 'paso', '17:00': 'paso', '18:00': 'paso', '19:00': null, '20:00': 'hay_clase', '21:00': null });
    expect(c.horas.every((h) => h.libre === (h.porque === null))).toBe(true);
  });

  it('cada coach dice si tiene cuenta: sin cuenta activa no le llega el aviso y la hoja dice «avísale tú» (bloque 8, punto 13)', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await makeEquipo(db, 'coach', { coachId: ross.id });
    const c = await leer(VIERNES);
    expect(c.coaches.map((x) => [x.short, x.sinCuenta])).toEqual([
      ['Gaby', true],
      ['Ross', false],
    ]);
  });

  it('«hoy» es el día de Cancún: a las 19:30 del miércoles (ya jueves en UTC) el miércoles aún se abre, desde las 8:00 PM', async () => {
    const noche = at('2026-11-25', '19:30'); // 00:30 UTC del 26
    expect(libres(await leer('2026-11-25', noche))).toEqual(['20:00', '21:00']);
    expect(libres(await leer('2026-11-26', noche))).toEqual(HORAS_PARA_ABRIR);
  });

  it('si las alumnas ya ven ese día: un día que aún no ven dice que no; abierto antes, que sí', async () => {
    expect((await leer('2026-12-04')).loVen).toBe(false);
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    expect((await leer('2026-12-04')).loVen).toBe(true);
  });

  it('un día que ya pasó, más allá de lo armado o una fecha que no existe: su mensaje', async () => {
    await expect(leer('2026-11-24')).rejects.toThrow('Este día ya pasó.');
    await expect(leer('2026-12-10')).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 9 dic.');
    await expect(leer('2026-02-30')).rejects.toThrow('Revisa la fecha.');
  });

  it('solo con «Agregar una clase o abrir un día antes»: Recepción y la coach no', async () => {
    for (const rol of ['recepcion', 'coach'] as const) {
      await expect(cuadroAbrirClase(db, await makeEquipo(db, rol), VIERNES, NOW, { storage })).rejects.toThrow(SIN_PERMISO);
    }
  });
});
