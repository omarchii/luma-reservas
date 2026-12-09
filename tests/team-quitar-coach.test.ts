import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, teamMember } from '@/db/schema';
import { reabrir } from '@/lib/booking/reabrir';
import { syncCatalog } from '@/lib/permissions/service';
import { removeTeamMember, updateTeamMember } from '@/lib/team/service';
import { SISTEMA, at, makeClass, makeSlots, makeStudio, type Studio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';
import { version } from './helpers/horario';

/*
 * Caso 8 de Fable de la 2b (decidido por el usuario el 2026-12-08): no se quita del equipo a una coach mientras dé un turno
 * del horario de siempre que vale hoy o más adelante, ni mientras tenga clases en pie por dar. Esconderla de la web sí se
 * puede. Volver a abrir un día no revive una clase de quien ya no está.
 */

// Lunes 7 de diciembre de 2026, 10:00 AM en Cancún.
const NOW = at('2026-12-07', '10:00');
let db: Db;
let studio: Studio;
let duena: Awaited<ReturnType<typeof makeMember>>;

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  duena = await makeMember(db);
  studio = await makeStudio(db);
});

const versionDe = async (id: string) => (await db.select({ v: teamMember.version }).from(teamMember).where(eq(teamMember.id, id)))[0].v;
const quitar = async (id: string) => removeTeamMember(db, duena, id, { expectedVersion: await versionDe(id), now: NOW });
const quitada = async (id: string) => (await db.select({ r: teamMember.removedAt }).from(teamMember).where(eq(teamMember.id, id)))[0].r !== null;

describe('quitar del equipo a una coach con turno o clases', () => {
  it('no se quita si da un turno del horario de siempre: dice cuál', async () => {
    for (const weekday of [0, 1, 2, 3]) await version(db, { weekday, turno: 'tarde', desde: '2000-01-01', horas: ['18:00', '19:00'], coachId: studio.coachId });
    await expect(quitar(studio.coachId)).rejects.toMatchObject({ message: 'Da las tardes de lunes a jueves: elige quién las da primero.' });
    expect(await quitada(studio.coachId)).toBe(false);
  });

  it('nombra mañanas y tardes, y los días sueltos uno por uno', async () => {
    await makeSlots(db, [
      { weekday: 5, startTime: '09:00', coachId: studio.coachId },
      { weekday: 0, startTime: '18:00', coachId: studio.coachId },
      { weekday: 2, startTime: '18:00', coachId: studio.coachId },
    ]);
    await expect(quitar(studio.coachId)).rejects.toMatchObject({ message: 'Da las mañanas del sábado y las tardes del lunes y miércoles: elige quién las da primero.' });
  });

  it('cuenta un turno que da desde una fecha que viene', async () => {
    await version(db, { weekday: 4, turno: 'manana', desde: '2026-12-18', horas: ['08:00'], coachId: studio.coachId });
    await expect(quitar(studio.coachId)).rejects.toMatchObject({ message: 'Da las mañanas del viernes: elige quién las da primero.' });
  });

  it('no cuenta un turno que ya dejó de dar, ni una hora apagada', async () => {
    const [otra] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    // El martes en la tarde lo daba ella hasta el 1 de diciembre; desde ahí, Ross.
    await version(db, { weekday: 1, turno: 'tarde', desde: '2000-01-01', horas: ['18:00'], coachId: studio.coachId });
    await version(db, { weekday: 1, turno: 'tarde', desde: '2026-12-01', horas: ['18:00'], coachId: otra.id });
    await makeSlots(db, [{ weekday: 3, startTime: '09:00', coachId: studio.coachId, active: false }]);
    await quitar(studio.coachId);
    expect(await quitada(studio.coachId)).toBe(true);
  });

  it('no se quita si tiene clases en pie por dar: dice cuántas', async () => {
    await makeClass(db, studio, '2026-12-08', '08:00');
    await makeClass(db, studio, '2026-12-09', '08:00');
    await makeClass(db, studio, '2026-12-10', '08:00');
    // Las que ya pasaron y las canceladas no cuentan.
    await makeClass(db, studio, '2026-12-07', '08:00');
    const cancelada = await makeClass(db, studio, '2026-12-11', '08:00');
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cancelada));
    await expect(quitar(studio.coachId)).rejects.toMatchObject({ message: 'Tiene 3 clases por dar: cámbialas de coach primero.' });
    expect(await quitada(studio.coachId)).toBe(false);
  });

  it('cuenta la que ya empezó y no ha terminado: a media clase no se queda sin quien pase lista', async () => {
    // 9:30 a 10:20; son las 10:00.
    await makeClass(db, studio, '2026-12-07', '09:30');
    await expect(quitar(studio.coachId)).rejects.toMatchObject({ message: 'Tiene 1 clase por dar: cámbiala de coach primero.' });
  });

  it('con una sola clase lo dice en singular', async () => {
    await makeClass(db, studio, '2026-12-08', '08:00');
    await expect(quitar(studio.coachId)).rejects.toMatchObject({ message: 'Tiene 1 clase por dar: cámbiala de coach primero.' });
  });

  it('sin turno ni clases por dar, se quita', async () => {
    await makeClass(db, studio, '2026-12-07', '08:00');
    expect(await quitar(studio.coachId)).toMatchObject({ id: studio.coachId, name: 'Gaby' });
    expect(await quitada(studio.coachId)).toBe(true);
  });
});

/*
 * Revisión de los casos de Fable de la 2b (caso 8): cambiar a una instructora a otro tipo de ficha es dejar de dar clases
 * por otra puerta. Se revisa igual que quitarla, con el mismo error.
 */
describe('cambiar a una instructora a otro tipo de ficha', () => {
  const comoFundadora = async (id: string) => {
    const [r] = await db.select().from(teamMember).where(eq(teamMember.id, id));
    return updateTeamMember(db, duena, id, { name: r.name, certification: r.certification, bio: r.bio, kind: 'fundadora', photoId: r.photoId }, { expectedVersion: r.version, now: NOW });
  };
  const tipo = async (id: string) => (await db.select({ k: teamMember.kind }).from(teamMember).where(eq(teamMember.id, id)))[0].k;

  it('no se cambia si da un turno del horario de siempre', async () => {
    for (const weekday of [0, 1, 2, 3]) await version(db, { weekday, turno: 'tarde', desde: '2000-01-01', horas: ['18:00'], coachId: studio.coachId });
    await expect(comoFundadora(studio.coachId)).rejects.toMatchObject({ message: 'Da las tardes de lunes a jueves: elige quién las da primero.' });
    expect(await tipo(studio.coachId)).toBe('instructora');
  });

  it('no se cambia si tiene clases por dar', async () => {
    await makeClass(db, studio, '2026-12-08', '08:00');
    await expect(comoFundadora(studio.coachId)).rejects.toMatchObject({ message: 'Tiene 1 clase por dar: cámbiala de coach primero.' });
    expect(await tipo(studio.coachId)).toBe('instructora');
  });

  it('sin turno ni clases, se cambia; y cambiar otra cosa de una instructora con turno no se frena', async () => {
    await comoFundadora(studio.coachId);
    expect(await tipo(studio.coachId)).toBe('fundadora');
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await version(db, { weekday: 4, turno: 'tarde', desde: '2000-01-01', horas: ['18:00'], coachId: ross.id });
    await updateTeamMember(db, duena, ross.id, { name: ross.name, certification: ross.certification, bio: 'Bio nueva.', kind: 'instructora', photoId: null }, { expectedVersion: ross.version, now: NOW });
    expect((await db.select({ b: teamMember.bio }).from(teamMember).where(eq(teamMember.id, ross.id)))[0].b).toBe('Bio nueva.');
  });
});

describe('volver a abrir un día con una clase de quien ya no está', () => {
  const cerradaPorElDia = async (id: string) => db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW, cancelOrigen: 'dia' }).where(eq(classSession.id, id));
  const estado = async (id: string) => (await db.select({ s: classSession.status }).from(classSession).where(eq(classSession.id, id)))[0].s;

  it('si solo hay clases suyas, no revive ninguna y lo dice', async () => {
    const id = await makeClass(db, studio, '2026-12-09', '19:00');
    await cerradaPorElDia(id);
    await quitar(studio.coachId);
    await expect(reabrir(db, SISTEMA, { date: '2026-12-09', parte: 'dia' }, NOW)).rejects.toMatchObject({
      message: 'Gaby ya no está en el equipo: su clase de las 7:00 PM no se puede volver a abrir. Abre otra en ese hueco.',
    });
    expect(await estado(id)).toBe('cancelada');
  });

  it('abre las demás de esa parte y la de quien se fue se queda cerrada, contada aparte', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const suya = await makeClass(db, studio, '2026-12-09', '19:00');
    const [otra] = await db
      .insert(classSession)
      .values({ localDate: '2026-12-09', startsAt: at('2026-12-09', '18:00'), durationMinutes: 50, coachId: ross.id })
      .returning({ id: classSession.id });
    await cerradaPorElDia(suya);
    await cerradaPorElDia(otra.id);
    await quitar(studio.coachId);
    expect(await reabrir(db, SISTEMA, { date: '2026-12-09', parte: 'tarde' }, NOW)).toEqual({ reabiertas: 1, ocupadas: 0, sinCoach: 1 });
    expect(await estado(otra.id)).toBe('programada');
    expect(await estado(suya)).toBe('cancelada');
  });

  it('una coach que pasó a otro tipo de ficha tampoco: ya no da clases', async () => {
    const id = await makeClass(db, studio, '2026-12-09', '19:00');
    await cerradaPorElDia(id);
    await db.update(teamMember).set({ kind: 'fundadora' }).where(eq(teamMember.id, studio.coachId));
    await expect(reabrir(db, SISTEMA, { date: '2026-12-09', parte: 'dia' }, NOW)).rejects.toMatchObject({
      message: 'Gaby ya no da clases: su clase de las 7:00 PM no se puede volver a abrir. Abre otra en ese hueco.',
    });
  });
});
