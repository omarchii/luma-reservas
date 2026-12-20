import { and, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { classSession, scheduleVersion, teamMember } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { candadoDelDia } from '@/lib/booking/class-move';
import { YA_RESERVADA, alguienAbrio } from '@/lib/booking/clase-extra';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { grantPackage } from '@/lib/booking/packages';
import { abrirClaseEquipo } from '@/lib/equipo/abrir';
import { agregarAlHorarioEquipo, deshacerAgregarAlHorarioEquipo } from '@/lib/equipo/agregar-horario';
import { reservarPorAlumna } from '@/lib/equipo/reservas';
import { SISTEMA, at, makeStudent } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { LUNES, de, semanaDePrueba, type Semana } from '../helpers/horario';
import type { Equipo } from '@/lib/equipo/acceso';
import { SON_CUATRO, guardarHorario, leerHorario } from '@/lib/equipo/horario';
import { startRealPostgres } from './helpers';
import { holdClass, overlapTools, reason } from './overlap';

/*
 * Crítica 1 (spec 2026-12-15 §6 y §5, §13): el horario con varias coaches por turno y «Todos los lunes», con Postgres
 * real. Hoy es el lunes 7 de diciembre a las 10:00: las alumnas ven hasta el 14 y las clases están armadas hasta el 28.
 * Cada caso usa otro día y turno, para no depender del orden.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let s: Semana;
let gerencia: Equipo;
let vero: string;

beforeAll(async () => {
  ctx = await startRealPostgres();
  s = await semanaDePrueba(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  // Armado hasta el 28: así hay dos lunes ya creados que las alumnas aún no ven (el 21 y el 28).
  await generateSessionsIfDue(ctx.db, at('2026-12-14', '10:00'));
  [{ id: vero }] = await ctx.db.insert(teamMember).values({ name: 'Vero', role: 'Instructora', kind: 'instructora', sortOrder: 7 }).returning({ id: teamMember.id });
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());
const { overlap } = overlapTools(() => ctx);
/** El candado de aviso que toman guardar el horario y «Todos los …» antes que nada: con él tomado, los dos llegan juntos. */
const holdHorario = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);

const marcaDel = async (weekday: number, turno: 'manana' | 'tarde') =>
  (await leerHorario(ctx.db, gerencia, LUNES)).turnos.find((t) => t.weekday === weekday && t.turno === turno)?.marca ?? '';

describe('el horario con varias coaches (F3) con Postgres real', () => {
  it('cuatro coaches en un turno se guardan, cada hora con la suya; con cinco o con una hora repetida no se guarda nada', async () => {
    const cuatro = [...de(s.jose, ['07:00']), ...de(s.andy, ['08:00']), ...de(s.ross, ['09:00']), ...de(s.studio.coachId, ['10:00'])];
    const guardar = async (horas: ReturnType<typeof de>) =>
      guardarHorario(ctx.newDb(), gerencia, { weekday: 2, turno: 'manana', desde: '2026-12-16', horas, marca: await marcaDel(2, 'manana') }, LUNES);
    await expect(guardar([...cuatro, ...de(vero, ['11:00'])])).rejects.toMatchObject({ message: SON_CUATRO, field: 'horas' });
    await expect(guardar([...de(s.jose, ['08:00']), ...de(s.andy, ['08:00'])])).rejects.toMatchObject({ message: 'Hay una hora repetida.', field: 'horas' });
    const r = await guardar(cuatro);
    expect(r.turno.cambios[0].horas.map((h) => [h.time, h.coachId])).toEqual([
      ['07:00', s.jose],
      ['08:00', s.andy],
      ['09:00', s.ross],
      ['10:00', s.studio.coachId],
    ]);
  });
});

const aLas = (fecha: string, time: string) =>
  ctx.db.select().from(classSession).where(and(eq(classSession.startsAt, at(fecha, time)), eq(classSession.status, 'programada')));
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const agregar = (date: string, time: string, coachId: string) => agregarAlHorarioEquipo(ctx.newDb(), gerencia, { date, time, coachId }, LUNES);

describe('«Todos los lunes» (F2) con Postgres real', () => {
  it('lunes en la tarde: un cambio ya programado para el 28 se queda, el 28 ya tiene clase a esa hora y «Deshacer» deja todo como estaba', async () => {
    // Desde el 28, Ross a las 6 y 7 PM (guardado y aplicado como en Ajustes); el 28 alguien abrió una a las 9 PM.
    await guardarHorario(ctx.db, gerencia, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: de(s.ross, ['18:00', '19:00']), marca: await marcaDel(0, 'tarde') }, LUNES);
    await abrirClaseEquipo(ctx.db, gerencia, { date: '2026-12-28', time: '21:00', coachId: s.ross }, LUNES);
    const antes = await marcaDel(0, 'tarde');
    const r = await agregar('2026-12-14', '21:00', s.andy);
    expect(r).toMatchObject({ desde: '2026-12-21', choques: ['2026-12-28'] });
    expect((await aLas('2026-12-14', '21:00')).map((c) => [c.extra, c.coachId])).toEqual([[true, s.andy]]);
    expect((await aLas('2026-12-21', '21:00')).map((c) => [c.extra, c.coachId])).toEqual([[false, s.andy]]);
    expect((await aLas('2026-12-28', '21:00')).map((c) => [c.extra, c.coachId])).toEqual([[true, s.ross]]);
    const t = (await leerHorario(ctx.db, gerencia, LUNES)).turnos.find((x) => x.weekday === 0 && x.turno === 'tarde')!;
    expect(t.cambios.map((c) => [c.desde, c.horas.map((h) => h.time)])).toEqual([
      ['2026-12-21', ['18:00', '19:00', '20:00', '21:00']],
      ['2026-12-28', ['18:00', '19:00', '21:00']],
    ]);
    await deshacerAgregarAlHorarioEquipo(ctx.newDb(), gerencia, r.deshacer, LUNES);
    expect(await marcaDel(0, 'tarde')).toBe(antes);
    expect(await aLas('2026-12-14', '21:00')).toEqual([]);
    expect(await aLas('2026-12-21', '21:00')).toEqual([]);
    // La que ya estaba el 28 no es del agregado: se queda.
    expect((await aLas('2026-12-28', '21:00')).map((c) => c.coachId)).toEqual([s.ross]);
  });

  it('miércoles en la tarde: choques en dos fechas', async () => {
    for (const date of ['2026-12-16', '2026-12-23']) await abrirClaseEquipo(ctx.db, gerencia, { date, time: '21:00', coachId: s.ross }, LUNES);
    const r = await agregar('2026-12-09', '21:00', s.andy);
    expect(r).toMatchObject({ desde: '2026-12-16', choques: ['2026-12-16', '2026-12-23'] });
  });

  it('dos «Todos los jueves» a la misma hora a la vez: entra uno; el otro lee «Alguien acaba de agregar…»', async () => {
    const r = await overlap<unknown>(holdHorario, [() => agregar('2026-12-10', '19:00', s.andy), () => agregar('2026-12-10', '19:00', s.ross)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(motivo(r.find((x) => x.status === 'rejected')!)).toBe(alguienAbrio('19:00'));
    const versiones = await ctx.db.select().from(scheduleVersion).where(and(eq(scheduleVersion.weekday, 3), eq(scheduleVersion.turno, 'tarde')));
    // Una sola versión nueva, la del 17 (las de antes, si `semanaDePrueba` trae alguna, no cuentan).
    expect(versiones.filter((v) => v.desde > '2026-12-14').map((v) => v.desde)).toEqual(['2026-12-17']);
  });

  it('«Todos los …» mientras alguien guarda ese turno en Ajustes, en los dos órdenes: nunca se pisa lo del otro', async () => {
    // Viernes en la tarde: «agregar» primero; Ajustes, con la marca que leyó antes, choca.
    const marcaViernes = await marcaDel(4, 'tarde');
    const guardarViernes = () =>
      guardarHorario(ctx.newDb(), gerencia, { weekday: 4, turno: 'tarde', desde: '2026-12-18', horas: de(s.jose, ['18:00']), marca: marcaViernes }, LUNES);
    const a = await overlap<unknown>(holdHorario, [() => agregar('2026-12-11', '20:00', s.andy), guardarViernes], { inOrder: true });
    expect(a.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(motivo(a[1])).toBe(MIENTRAS_LO_VEIAS);
    // Sábado en la mañana: Ajustes primero; «agregar» lee lo que guardó y le suma su hora.
    const marcaSabado = await marcaDel(5, 'manana');
    const guardarSabado = () =>
      guardarHorario(ctx.newDb(), gerencia, { weekday: 5, turno: 'manana', desde: '2026-12-19', horas: de(s.jose, ['08:00']), marca: marcaSabado }, LUNES);
    const b = await overlap<unknown>(holdHorario, [guardarSabado, () => agregar('2026-12-12', '10:00', s.andy)], { inOrder: true });
    expect(b.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const sab = (await leerHorario(ctx.db, gerencia, LUNES)).turnos.find((x) => x.weekday === 5 && x.turno === 'manana')!;
    expect(sab.cambios.map((c) => [c.desde, c.horas.map((h) => `${h.time} ${h.coachId}`)])).toEqual([['2026-12-19', [`08:00 ${s.jose}`, `10:00 ${s.andy}`]]]);
  });

  it('«Deshacer» mientras alguien reserva una de sus clases, en los dos órdenes: o se deshace sin la reserva, o la reserva se queda y no se deshace nada', async () => {
    for (const [primero, date, time] of [
      ['deshacer', '2026-12-08', '20:00'],
      ['reservar', '2026-12-08', '11:00'],
    ] as const) {
      const r = await agregar(date, time, s.andy);
      // La del martes 15 la creó el horario: las alumnas aún no la ven, el equipo sí le reserva (decisión 5).
      const [cls] = await aLas('2026-12-15', time);
      const alumna = await makeStudent(ctx.db, `Martes ${primero}`);
      await grantPackage(ctx.db, SISTEMA, { studentId: alumna, typeKey: '12' }, LUNES);
      const deshacer = () => deshacerAgregarAlHorarioEquipo(ctx.newDb(), gerencia, r.deshacer, LUNES);
      const reservar = () => reservarPorAlumna(ctx.newDb(), gerencia, { studentId: alumna, classId: cls.id }, LUNES);
      const x = await overlap<unknown>(holdClass(cls.id), primero === 'deshacer' ? [deshacer, reservar] : [reservar, deshacer], { inOrder: true });
      expect(x.map((y) => y.status), primero).toEqual(['fulfilled', 'rejected']);
      if (primero === 'deshacer') {
        expect(await aLas('2026-12-15', time)).toEqual([]);
        expect(await aLas(date, time)).toEqual([]);
      } else {
        expect(motivo(x[1])).toBe(YA_RESERVADA);
        expect(await aLas('2026-12-15', time)).toHaveLength(1);
        expect(await aLas(date, time)).toHaveLength(1);
      }
    }
  });

  it('«Todos los …» a la vez que «Agregar una clase» a la misma hora, en los dos órdenes: entra una sola clase', async () => {
    // Viernes en la mañana (el 11, que ya ven) y sábado en la tarde (el 12): días y turnos que no usa ningún otro caso.
    for (const [primero, date, time] of [
      ['agregar', '2026-12-11', '09:00'],
      ['abrir', '2026-12-12', '18:00'],
    ] as const) {
      const weekday = date === '2026-12-11' ? 4 : 5;
      const turno = time < '14:00' ? 'manana' : 'tarde';
      const antes = (await ctx.db.select().from(scheduleVersion).where(and(eq(scheduleVersion.weekday, weekday), eq(scheduleVersion.turno, turno)))).length;
      const todos = () => agregar(date, time, s.andy);
      const una = () => abrirClaseEquipo(ctx.newDb(), gerencia, { date, time, coachId: s.ross }, LUNES);
      // Con el candado del día tomado, los dos llegan juntos: «agregar» ya pasó sus revisiones y espera para crear su extra.
      const x = await overlap<unknown>((tx) => candadoDelDia(tx, date), primero === 'agregar' ? [todos, una] : [una, todos], { inOrder: true });
      expect(x.map((y) => y.status), primero).toEqual(['fulfilled', 'rejected']);
      expect(motivo(x[1])).toBe(alguienAbrio(time));
      const clases = await aLas(date, time);
      expect(clases.map((c) => c.coachId)).toEqual([primero === 'agregar' ? s.andy : s.ross]);
      const despues = (await ctx.db.select().from(scheduleVersion).where(and(eq(scheduleVersion.weekday, weekday), eq(scheduleVersion.turno, turno)))).length;
      // Si «agregar» no entró, no dejó nada en el horario.
      expect(despues - antes).toBe(primero === 'agregar' ? 1 : 0);
    }
  });
});
