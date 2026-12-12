import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { fraseSaludo, leerSaludo, resumenDelDia } from '@/lib/equipo/inicio/saludo';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

describe('la frase', () => {
  const dia = { clases: 6, tomados: 22, cupo: 30, sigue: { time: '09:00', coach: 'Mary Tere', llena: true } };
  it('computadora, estudio y coach; celular más corta', () => {
    expect(fraseSaludo(dia, 'estudio', 'pc')).toBe('Hoy hay 6 clases y van 22 de 30 lugares. Sigue Mary Tere a las 9:00 AM, llena.');
    expect(fraseSaludo({ ...dia, clases: 2, tomados: 9, cupo: 10 }, 'coach', 'pc')).toBe('Hoy das 2 clases y van 9 de 10 lugares. Sigue la de las 9:00 AM, llena.');
    expect(fraseSaludo(dia, 'estudio', 'cel')).toBe('6 clases · van 22 de 30 lugares');
  });
  it('sin clases, después de la última y sin «llena»', () => {
    expect(fraseSaludo({ clases: 0, tomados: 0, cupo: 0, sigue: null }, 'estudio', 'pc')).toBe('Hoy no hay clases.');
    for (const ancho of ['cel', 'pc'] as const) expect(fraseSaludo({ clases: 0, tomados: 0, cupo: 0, sigue: null }, 'coach', ancho)).toBe('Hoy no das clases.');
    expect(fraseSaludo({ ...dia, sigue: null }, 'estudio', 'pc')).toBe('Hoy hay 6 clases y van 22 de 30 lugares.');
    expect(fraseSaludo({ ...dia, clases: 1, sigue: { ...dia.sigue, llena: false } }, 'estudio', 'pc')).toBe('Hoy hay 1 clase y van 22 de 30 lugares. Sigue Mary Tere a las 9:00 AM.');
  });
});

describe('la lectura', () => {
  let db: Db;
  let studio: Studio;
  const NOW = at('2026-12-09', '08:30');
  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
  });
  it('cuenta clases y lugares de hoy sin las canceladas; «sigue» es la próxima que no ha empezado', async () => {
    const ocho = await makeClass(db, studio, '2026-12-09', '08:00');
    const nueve = await makeClass(db, studio, '2026-12-09', '09:00');
    const seis = await makeClass(db, studio, '2026-12-09', '18:00');
    await fillClass(db, nueve, at('2026-12-08', '10:00'));
    await cancelClass(db, SISTEMA, { classId: seis }, at('2026-12-08', '10:00'));
    void ocho;
    const s = await leerSaludo(db, await makeEquipo(db, 'duena'), NOW);
    expect(s).toMatchObject({ momento: 'Buenos días', fecha: 'miércoles 9 de diciembre', quien: 'estudio', dia: { clases: 2, tomados: 5, cupo: 10, sigue: { time: '09:00', llena: true } } });
  });
  it('la coach cuenta solo sus clases; sin permisos de clases, sin día', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await makeClass(db, studio, '2026-12-09', '09:00');
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await makeClass(db, { ...studio, coachId: ross.id }, '2026-12-09', '10:00');
    expect(await leerSaludo(db, coach, NOW)).toMatchObject({ quien: 'coach', dia: { clases: 1, sigue: { time: '09:00' } } });
    expect((await leerSaludo(db, await makeEquipo(db, 'duena'), NOW)).dia).toMatchObject({ clases: 2, cupo: 10 });
    const nadie = await makeEquipo(db, 'duena', { permissions: [] });
    expect(await leerSaludo(db, nadie, NOW)).toMatchObject({ quien: 'otro', dia: null });
  });
});

it('resumenDelDia es pura', () => {
  expect(resumenDelDia([], new Date())).toEqual({ clases: 0, tomados: 0, cupo: 0, sigue: null, siguen: [] });
});

it('«llena» con la regla de la tarjeta: un lugar apartado para la lista de espera no cuenta como libre', () => {
  const now = new Date('2026-12-11T14:00:00Z');
  const lugar = (n: number, ocupado: boolean, apartado = false) =>
    ({ reformer: { id: `r${n}`, number: n, label: `${n}` }, reserva: ocupado ? ({} as never) : null, apartado });
  const clase = {
    status: 'programada',
    startsAt: new Date('2026-12-11T15:00:00Z'),
    time: '09:00',
    coach: { short: 'Mary Tere' },
    ocupados: 2,
    lugares: [lugar(1, true), lugar(2, true), lugar(3, false, true)],
  } as unknown as Parameters<typeof resumenDelDia>[0][number];
  const dia = resumenDelDia([clase], now);
  expect(dia.sigue?.llena).toBe(true);
  expect(fraseSaludo(dia, 'estudio', 'pc')).toBe('Hoy hay 1 clase y van 2 de 3 lugares. Sigue Mary Tere a las 9:00 AM, llena.');
});
