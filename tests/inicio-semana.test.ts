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
    const s = await leerSemanaCoach(db, coach, at('2026-12-13', '23:30'));
    expect(s?.[0].dia).toBe('2026-12-07');
    expect(s?.[6]).toMatchObject({ dia: '2026-12-13', hoy: true });
  });
  it('sin clases en la semana, sin frase; una sola clase, en singular', () => {
    expect(fraseSemana([{ dia: '2026-12-07', hoy: true, manana: 0, tarde: 0 }])).toBeNull();
    expect(tituloSemana([{ dia: '2026-12-07', hoy: true, manana: 1, tarde: 0 }])).toBe('Tu semana · 1 clase');
  });
});
