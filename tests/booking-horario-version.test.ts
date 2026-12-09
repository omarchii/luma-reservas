import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession, scheduleVersion, setting, teamMember } from '@/db/schema';
import { armarHorizonte, generateSessions, generateSessionsIfDue, horizonteDias } from '@/lib/booking/clock';
import { horasPara } from '@/lib/booking/horario-version';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { studioTime } from '@/lib/booking/time';
import { readState, writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { at, makeSlots, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
/** Lunes 23 de noviembre de 2026, 10:00 AM. */
const NOW = at('2026-11-23', '10:00');
const clases = async () =>
  (await db.select({ d: classSession.localDate, t: classSession.startsAt, slot: classSession.slotId }).from(classSession).orderBy(classSession.startsAt)).map((c) => [c.d, studioTime(c.t)]);

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});

describe('las horas que le tocan a cada fecha', () => {
  it('por turno, la versión de su día con el desde más alto que no pasa de la fecha', async () => {
    const [ocho, dieciocho] = await makeSlots(db, [
      { weekday: 0, startTime: '08:00', coachId: studio.coachId },
      { weekday: 0, startTime: '18:00', coachId: studio.coachId },
    ]);
    // Desde el lunes 7 de diciembre la tarde del lunes cambia (7 y 8 PM con otra coach); la mañana sigue igual.
    const [andy] = await db.insert(teamMember).values({ name: 'Andy', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const [s19, s20] = await makeSlots(db, [
      { weekday: 0, startTime: '19:00', coachId: andy.id, desde: '2026-12-07' },
      { weekday: 0, startTime: '20:00', coachId: andy.id, desde: '2026-12-07', durationMinutes: 55 },
    ]);
    const h = await horasPara(db, '2026-11-30', '2026-12-07');
    expect([...h.keys()]).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
    expect(h.get('2026-11-30')!.map((x) => [x.startTime, x.turno, x.slotId])).toEqual([
      ['08:00', 'manana', ocho],
      ['18:00', 'tarde', dieciocho],
    ]);
    expect(h.get('2026-12-01')).toEqual([]);
    expect(h.get('2026-12-07')!.map((x) => [x.startTime, x.turno, x.slotId, x.coachId, x.durationMinutes])).toEqual([
      ['08:00', 'manana', ocho, studio.coachId, 50],
      ['19:00', 'tarde', s19, andy.id, 50],
      ['20:00', 'tarde', s20, andy.id, 55],
    ]);
    expect(h.get('2026-12-07')![1]).toMatchObject({ weekday: 0, versionId: expect.any(String) });
    expect(h.get('2026-12-07')![1].versionId).not.toBe(h.get('2026-12-07')![0].versionId);
  });

  it('una versión sin horas quita el turno desde su fecha; las horas apagadas no cuentan', async () => {
    await makeSlots(db, [
      { weekday: 1, startTime: '08:00', coachId: studio.coachId },
      { weekday: 1, startTime: '09:00', coachId: studio.coachId, active: false },
      { weekday: 1, startTime: '18:00', coachId: studio.coachId },
    ]);
    // «Quitar este turno desde el martes 8».
    await db.insert(scheduleVersion).values({ weekday: 1, turno: 'tarde', desde: '2026-12-08' });
    const h = await horasPara(db, '2026-12-01', '2026-12-08');
    expect(h.get('2026-12-01')!.map((x) => x.startTime)).toEqual(['08:00', '18:00']);
    expect(h.get('2026-12-08')!.map((x) => x.startTime)).toEqual(['08:00']);
  });

  it('una versión que empieza después del rango no cuenta; un rango al revés no trae fechas', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId, desde: '2026-12-14' }]);
    expect((await horasPara(db, '2026-11-30', '2026-12-07')).get('2026-12-07')).toEqual([]);
    expect((await horasPara(db, '2026-12-14', '2026-12-14')).get('2026-12-14')!.map((x) => x.startTime)).toEqual(['18:00']);
    expect((await horasPara(db, '2026-12-08', '2026-12-07')).size).toBe(0);
  });
});

describe('el reloj con versiones', () => {
  const reglas = (abreDias: number) => ({ ...DEFAULT_BOOKING_RULES, abreDias });

  it('el horizonte es abreDias + 7', () => {
    expect(horizonteDias({ abreDias: 7 })).toBe(14);
    expect(horizonteDias({ abreDias: 1 })).toBe(8);
  });

  it('cada fecha sale con la versión que le toca, y cambia de versión en su fecha', async () => {
    await makeSlots(db, [
      { weekday: 0, startTime: '18:00', coachId: studio.coachId },
      { weekday: 0, startTime: '19:00', coachId: studio.coachId, desde: '2026-12-07' },
    ]);
    // De hoy (lunes 23, ya pasaron las 10 AM, no las 6 PM) al lunes 7.
    expect(await generateSessions(db, NOW)).toBe(3);
    expect(await clases()).toEqual([
      ['2026-11-23', '18:00'],
      ['2026-11-30', '18:00'],
      ['2026-12-07', '19:00'],
    ]);
  });

  it('con desde y hasta: solo ese rango, y nunca antes de hoy', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId }]);
    expect(await generateSessions(db, NOW, { desde: '2026-11-30', hasta: '2026-11-30' })).toBe(1);
    expect(await generateSessions(db, NOW, { desde: '2026-11-01', hasta: '2026-11-23' })).toBe(1);
    expect(await clases()).toEqual([
      ['2026-11-23', '18:00'],
      ['2026-11-30', '18:00'],
    ]);
  });

  it('solo crea fechas nuevas: una versión nueva no rehace lo ya creado ni duplica una clase movida a mano', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId }]);
    // Lunes 23, 30 y 7.
    expect(await generateSessionsIfDue(db, NOW)).toBe(3);
    // El equipo movió la del 30 a las 7 PM (ajustada a mano).
    const [del30] = await db.select().from(classSession).where(eq(classSession.localDate, '2026-11-30'));
    await db.update(classSession).set({ startsAt: at('2026-11-30', '19:00'), movedAt: NOW, movedFrom: del30.startsAt, ajustadaAt: NOW }).where(eq(classSession.id, del30.id));
    // Una versión nueva de la tarde del lunes desde el 30 (la misma hora, otra versión): a las 6 PM ya no hay clase en pie
    // ese día, pero lo ya creado no se rehace.
    const [s18] = await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId, desde: '2026-11-30' }]);
    expect(await generateSessionsIfDue(db, at('2026-11-23', '23:00'))).toBe(0);
    // Martes 24: entra el martes 8, sin clases.
    expect(await generateSessionsIfDue(db, at('2026-11-24', '06:00'))).toBe(0);
    expect((await db.select().from(classSession).where(eq(classSession.localDate, '2026-11-30'))).map((c) => c.id)).toEqual([del30.id]);
    // Lunes 30: entran del 9 al 14; el lunes 14 sale con la versión nueva.
    expect(await generateSessionsIfDue(db, at('2026-11-30', '06:00'))).toBe(1);
    const [del14] = await db.select().from(classSession).where(eq(classSession.localDate, '2026-12-14'));
    expect(del14.slotId).toBe(s18);
    expect(await readState(db, 'reservas.clases_hasta')).toBe('2026-12-14');
  });

  it('el horizonte sigue a abreDias: subirlo crea las fechas que faltan; bajarlo no borra ni crea nada', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId }]);
    expect(await generateSessionsIfDue(db, NOW)).toBe(3);
    expect(await readState(db, 'reservas.clases_hasta')).toBe('2026-12-07');
    // A 14 días: el horizonte llega al lunes 14 (hoy + 21) y solo crea esa fecha.
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: reglas(14) });
    expect(await generateSessionsIfDue(db, at('2026-11-23', '11:00'))).toBe(1);
    expect(await readState(db, 'reservas.clases_hasta')).toBe('2026-12-14');
    // A 3 días: el horizonte (martes 24 + 10 = jueves 4) queda antes de lo creado; nada se borra.
    await db.update(setting).set({ value: reglas(3) }).where(eq(setting.key, BOOKING_RULES_KEY));
    expect(await generateSessionsIfDue(db, at('2026-11-24', '06:00'))).toBe(0);
    expect(await clases()).toEqual([
      ['2026-11-23', '18:00'],
      ['2026-11-30', '18:00'],
      ['2026-12-07', '18:00'],
      ['2026-12-14', '18:00'],
    ]);
    expect(await readState(db, 'reservas.clases_hasta')).toBe('2026-12-14');
  });
});

describe('armar el horizonte al cargar el horario: toda fecha con clases queda dentro de clases_hasta', () => {
  const hasta = () => readState<string>(db, 'reservas.clases_hasta');
  const delDia = async (fecha: string) => (await db.select({ t: classSession.startsAt }).from(classSession).where(eq(classSession.localDate, fecha))).map((c) => studioTime(c.t));

  it('en una base nueva deja clases_hasta en hoy + horizonte; otra llamada o una vuelta del reloj no crean nada', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId }]);
    expect(await armarHorizonte(db, NOW)).toBe(3);
    expect(await hasta()).toBe('2026-12-07');
    expect(await armarHorizonte(db, NOW)).toBe(0);
    expect(await generateSessionsIfDue(db, at('2026-11-23', '23:00'))).toBe(0);
    expect(await clases()).toHaveLength(3);
    expect(await hasta()).toBe('2026-12-07');
  });

  it('no baja clases_hasta si ya era mayor', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId }]);
    await writeState(db, 'reservas.clases_hasta', '2026-12-20');
    expect(await armarHorizonte(db, NOW)).toBe(3);
    expect(await hasta()).toBe('2026-12-20');
  });

  it('el reloj, tras varios días sin correr, arranca en hoy y no crea fechas pasadas', async () => {
    await makeSlots(db, [
      { weekday: 0, startTime: '18:00', coachId: studio.coachId },
      { weekday: 1, startTime: '18:00', coachId: studio.coachId },
    ]);
    // Lunes 23, 30 y 7; martes 24 y 1.
    expect(await generateSessionsIfDue(db, NOW)).toBe(5);
    expect(await hasta()).toBe('2026-12-07');
    // No corre hasta el jueves 10: el martes 8 ya pasó y no se crea; entran del 10 al 24 (lunes 14 y 21, martes 15 y 22).
    expect(await generateSessionsIfDue(db, at('2026-12-10', '06:00'))).toBe(4);
    expect(await delDia('2026-12-08')).toEqual([]);
    expect((await db.select({ d: classSession.localDate }).from(classSession)).map((c) => c.d).filter((d) => d > '2026-12-07').sort()).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-21',
      '2026-12-22',
    ]);
    expect(await hasta()).toBe('2026-12-24');
  });

  it('con la base armada, una versión nueva con otra hora dentro del horizonte no hace que el reloj cree dobles', async () => {
    await makeSlots(db, [{ weekday: 0, startTime: '18:00', coachId: studio.coachId }]);
    expect(await armarHorizonte(db, NOW)).toBe(3);
    // Desde el lunes 30, la tarde del lunes pasa a las 7 PM (las clases ya creadas las ajusta guardar el horario, tarea 12).
    await makeSlots(db, [{ weekday: 0, startTime: '19:00', coachId: studio.coachId, desde: '2026-11-30' }]);
    expect(await generateSessionsIfDue(db, at('2026-11-23', '23:00'))).toBe(0);
    expect(await generateSessionsIfDue(db, at('2026-11-24', '06:00'))).toBe(0);
    expect(await delDia('2026-11-30')).toEqual(['18:00']);
    expect(await delDia('2026-12-07')).toEqual(['18:00']);
    // La primera fecha nueva sí sale con la versión nueva.
    expect(await generateSessionsIfDue(db, at('2026-11-30', '06:00'))).toBe(1);
    expect(await delDia('2026-12-14')).toEqual(['19:00']);
  });
});
