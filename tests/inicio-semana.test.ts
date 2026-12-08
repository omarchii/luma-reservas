import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { leerSemanaCoach } from '@/lib/equipo/inicio/semana';
import { fraseSemana, tituloSemana } from '@/lib/equipo/inicio/textos';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeClass, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

describe('la semana de la coach', () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
  });
  it('de lunes a domingo con HOY, mañana y tarde por día, sin canceladas ni las de otra coach; sin «ver sus clases», null', async () => {
    const studio = await makeStudio(db);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await makeClass(db, studio, '2026-12-07', '09:00'); // lunes, ya pasó: cuenta
    await makeClass(db, studio, '2026-12-09', '09:00');
    await makeClass(db, studio, '2026-12-09', '18:00');
    await makeClass(db, studio, '2026-12-13', '19:00'); // domingo
    await makeClass(db, studio, '2026-12-14', '09:00'); // el lunes que sigue: fuera
    await cancelClass(db, SISTEMA, { classId: await makeClass(db, studio, '2026-12-10', '09:00') }, at('2026-12-08', '10:00'));
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const deRoss = await makeClass(db, studio, '2026-12-11', '09:00');
    await db.update(classSession).set({ coachId: ross.id }).where(eq(classSession.id, deRoss));
    const s = await leerSemanaCoach(db, coach, at('2026-12-09', '07:00')); // miércoles
    expect(s?.map((d) => [d.dia, d.hoy, d.manana, d.tarde])).toEqual([
      ['2026-12-07', false, 1, 0], ['2026-12-08', false, 0, 0], ['2026-12-09', true, 1, 1], ['2026-12-10', false, 0, 0],
      ['2026-12-11', false, 0, 0], ['2026-12-12', false, 0, 0], ['2026-12-13', false, 0, 1],
    ]);
    expect(fraseSemana(s!)).toBe('Das clase el lunes en la mañana, el miércoles en la mañana y en la tarde y el domingo en la tarde.');
    expect(tituloSemana(s!)).toBe('Tu semana · 4 clases');
    expect(await leerSemanaCoach(db, await makeEquipo(db, 'recepcion'), at('2026-12-09', '07:00'))).toBeNull();
  });
  it('el domingo a las 23:30 de Cancún (ya lunes en UTC) sigue siendo su semana, con HOY en el domingo', async () => {
    const studio = await makeStudio(db);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await makeClass(db, studio, '2026-12-13', '19:00');
    await makeClass(db, studio, '2026-12-14', '09:00'); // el lunes que sigue: fuera
    const s = await leerSemanaCoach(db, coach, at('2026-12-13', '23:30'));
    expect(s?.[0].dia).toBe('2026-12-07');
    expect(s?.[6]).toEqual({ dia: '2026-12-13', hoy: true, manana: 0, tarde: 1 });
    expect(s).toHaveLength(7);
    expect(s?.some((d) => d.dia === '2026-12-14')).toBe(false);
    expect(tituloSemana(s!)).toBe('Tu semana · 1 clase');
  });
  it('las 14:00 en punto ya es tarde; las 13:59, mañana', async () => {
    const studio = await makeStudio(db);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await makeClass(db, studio, '2026-12-08', '13:59');
    await makeClass(db, studio, '2026-12-08', '14:00');
    const s = await leerSemanaCoach(db, coach, at('2026-12-08', '07:00'));
    expect(s?.[1]).toEqual({ dia: '2026-12-08', hoy: true, manana: 1, tarde: 1 });
  });
  it('con «ver sus clases» y sin ficha de coach: los siete días en 0, no null', async () => {
    const studio = await makeStudio(db);
    await makeClass(db, studio, '2026-12-09', '09:00'); // de la coach de la ficha, no de esta persona
    const sinFicha = await makeEquipo(db, 'coach');
    expect(sinFicha.coachId).toBeNull();
    const s = await leerSemanaCoach(db, sinFicha, at('2026-12-09', '07:00'));
    expect(s?.map((d) => d.dia)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(s?.every((d) => d.manana === 0 && d.tarde === 0)).toBe(true);
    expect(fraseSemana(s!)).toBeNull();
  });
  it('la semana que cambia de año: el viernes 2027-01-01 va del lunes 2026-12-28 al domingo 2027-01-03', async () => {
    const studio = await makeStudio(db);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await makeClass(db, studio, '2026-12-27', '09:00'); // domingo anterior: fuera
    await makeClass(db, studio, '2026-12-28', '09:00');
    await makeClass(db, studio, '2027-01-03', '18:00');
    await makeClass(db, studio, '2027-01-04', '09:00'); // lunes que sigue: fuera
    const s = await leerSemanaCoach(db, coach, at('2027-01-01', '10:00'));
    expect(s?.map((d) => [d.dia, d.hoy, d.manana, d.tarde])).toEqual([
      ['2026-12-28', false, 1, 0], ['2026-12-29', false, 0, 0], ['2026-12-30', false, 0, 0], ['2026-12-31', false, 0, 0],
      ['2027-01-01', true, 0, 0], ['2027-01-02', false, 0, 0], ['2027-01-03', false, 0, 1],
    ]);
  });
  it('con «ver todas las clases» además de «ver sus clases», solo cuenta las suyas', async () => {
    const studio = await makeStudio(db);
    const ambas = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_todas', 'clases.ver_propias'] });
    await makeClass(db, studio, '2026-12-09', '09:00');
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const deRoss = await makeClass(db, studio, '2026-12-09', '18:00');
    await db.update(classSession).set({ coachId: ross.id }).where(eq(classSession.id, deRoss));
    const s = await leerSemanaCoach(db, ambas, at('2026-12-09', '07:00'));
    expect(s?.[2]).toEqual({ dia: '2026-12-09', hoy: true, manana: 1, tarde: 0 });
    expect(tituloSemana(s!)).toBe('Tu semana · 1 clase');
  });
  it('sin clases en la semana, sin frase; una sola clase, en singular', () => {
    expect(fraseSemana([{ dia: '2026-12-07', hoy: true, manana: 0, tarde: 0 }])).toBeNull();
    expect(tituloSemana([{ dia: '2026-12-07', hoy: true, manana: 1, tarde: 0 }])).toBe('Tu semana · 1 clase');
  });
});
