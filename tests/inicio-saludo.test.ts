import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { cierreDeHoyPara, leerClasesDeHoy } from '@/lib/equipo/inicio/hoy';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import { fraseSaludo, leerSaludo, resumenDelDia } from '@/lib/equipo/inicio/saludo';
import { AHORA as AHORA_SALON, diaDelSalon } from '@/app/panel/muestrario/salon-pago/datos';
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
  it('el día entero cerrado (2B, caso C): la frase sola, en los dos anchos y a todo el equipo; con clases en pie, la cuenta de siempre', () => {
    const cerrado = { clases: 0, tomados: 0, cupo: 0, sigue: null, cerrado: true };
    for (const quien of ['estudio', 'coach'] as const) for (const ancho of ['cel', 'pc'] as const) expect(fraseSaludo(cerrado, quien, ancho)).toBe('Hoy el estudio está cerrado.');
    // Cerrado a media mañana con una clase ya empezada (caso D): cuenta la que quedó.
    expect(fraseSaludo({ clases: 1, tomados: 4, cupo: 5, sigue: null, cerrado: true }, 'estudio', 'cel')).toBe('1 clase · van 4 de 5 lugares');
    expect(resumenDelDia([], new Date(), { parte: 'dia', desde: null }).cerrado).toBe(true);
    expect(resumenDelDia([], new Date(), { parte: 'manana', desde: null }).cerrado).toBeUndefined();
    expect(resumenDelDia([], new Date(), { parte: 'dia', desde: '09:00' }).cerrado).toBeUndefined();
  });
});

describe('los lugares tomados con un lugar en pago (H8, revisión de T6)', () => {
  it('cuentan el apartado mientras pagan; «sigue» dice «llena» si era el último', () => {
    // El día del salón: 4 + 3 + 3 + 5 + 4 + 1 reservas, más Sofía pagando en la de las 9:00.
    expect(resumenDelDia(diaDelSalon('sin'), AHORA_SALON)).toMatchObject({ clases: 6, tomados: 20, cupo: 30 });
    expect(resumenDelDia(diaDelSalon('libre'), AHORA_SALON)).toMatchObject({ tomados: 21, sigue: { time: '09:00', llena: false } });
    expect(resumenDelDia(diaDelSalon('ultimo'), AHORA_SALON)).toMatchObject({ tomados: 22, sigue: { time: '09:00', llena: true } });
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

  describe('lo cerrado hoy (2B): se mira con todas las clases del día, también para la coach', () => {
    let ross: string;
    beforeEach(async () => {
      [{ id: ross }] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
      // La coach del estudio (la de la sesión) da la mañana; Ross, la tarde.
      for (const h of ['08:00', '09:00']) await makeClass(db, studio, '2026-12-09', h);
      for (const h of ['18:00', '19:00']) await fillClass(db, await makeClass(db, { ...studio, coachId: ross }, '2026-12-09', h), at('2026-12-08', '10:00'));
    });
    const coach = () => makeEquipo(db, 'coach', { coachId: studio.coachId });
    const SIETE = at('2026-12-09', '07:00');

    it('la tarde cerrada: a Gerencia se le dice; a la coach de la mañana, nada (regla 4); los lugares de hoy no cuentan la tarde', async () => {
      await closeDay(db, SISTEMA, { date: '2026-12-09', parte: 'tarde' }, SIETE);
      const duena = await makeEquipo(db, 'duena');
      expect(await cierreDeHoyPara(db, duena, SIETE)).toEqual({ parte: 'tarde', desde: null });
      expect(await cierreDeHoyPara(db, await coach(), SIETE)).toBeNull();
      expect((await leerNumeros(db, duena, SIETE)).lugares).toEqual({ tomados: 0, cupo: 10 });
      // A la coach le llegan solo las suyas.
      const suyas = await leerClasesDeHoy(db, await coach(), SIETE);
      expect(suyas.clases.map((c) => c.time)).toEqual(['08:00', '09:00']);
    });

    it('la mañana y la tarde cerradas cada una por su lado: «Hoy el estudio está cerrado.», también a la coach que solo da la mañana', async () => {
      await closeDay(db, SISTEMA, { date: '2026-12-09', parte: 'manana' }, SIETE);
      expect(await cierreDeHoyPara(db, await coach(), SIETE)).toEqual({ parte: 'manana', desde: null });
      expect((await leerSaludo(db, await coach(), SIETE)).dia).toMatchObject({ clases: 0 });
      expect(fraseSaludo((await leerSaludo(db, await coach(), SIETE)).dia!, 'coach', 'cel')).toBe('Hoy no das clases.');
      await closeDay(db, SISTEMA, { date: '2026-12-09', parte: 'tarde' }, SIETE);
      expect(await cierreDeHoyPara(db, await coach(), SIETE)).toEqual({ parte: 'dia', desde: null });
      for (const e of [await coach(), await makeEquipo(db, 'duena')]) {
        const { dia, quien } = await leerSaludo(db, e, SIETE);
        expect(fraseSaludo(dia!, quien as 'estudio' | 'coach', 'pc')).toBe('Hoy el estudio está cerrado.');
      }
    });

    it('sin permisos de clases (ni todas ni las suyas), nada cerrado y sin consultar la base', async () => {
      await closeDay(db, SISTEMA, { date: '2026-12-09' }, SIETE);
      const nadie = await makeEquipo(db, 'duena', { permissions: [] });
      expect(await cierreDeHoyPara(db, nadie, SIETE)).toBeNull();
      // Una base que truena si se le pregunta algo: no se consulta.
      const sinBase = new Proxy({}, { get: () => { throw new Error('no debía consultar'); } }) as Db;
      expect(await cierreDeHoyPara(sinBase, nadie, SIETE)).toBeNull();
      expect(await cierreDeHoyPara(db, await makeEquipo(db, 'duena'), SIETE)).toEqual({ parte: 'dia', desde: null });
    });

    it('el día cerrado con la de las 8:00 ya empezada: desde las 9:00, y el saludo cuenta la que quedó', async () => {
      const ya = at('2026-12-09', '08:20');
      await closeDay(db, SISTEMA, { date: '2026-12-09' }, ya);
      expect(await cierreDeHoyPara(db, await coach(), ya)).toEqual({ parte: 'dia', desde: '09:00' });
      const { dia } = await leerSaludo(db, await makeEquipo(db, 'duena'), ya);
      expect(dia).toMatchObject({ clases: 1 });
      // «Hoy el estudio está cerrado.» solo cuando la sección también lo dice (regla 3): aquí dice desde qué hora.
      expect(dia!.cerrado).toBeUndefined();
    });

    it('G: a la coach de la tarde, sin clases y con una de otra en pie, desde qué hora, y «Hoy no das clases.»', async () => {
      const ya = at('2026-12-09', '08:20');
      await closeDay(db, SISTEMA, { date: '2026-12-09' }, ya);
      const mt = await makeEquipo(db, 'coach', { coachId: ross });
      expect(await cierreDeHoyPara(db, mt, ya)).toEqual({ parte: 'dia', desde: '09:00' });
      const s = await leerSaludo(db, mt, ya);
      expect(fraseSaludo(s.dia!, 'coach', 'cel')).toBe('Hoy no das clases.');
    });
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
