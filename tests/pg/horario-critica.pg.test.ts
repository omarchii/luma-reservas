import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { teamMember } from '@/db/schema';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { at } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { LUNES, de, semanaDePrueba, type Semana } from '../helpers/horario';
import type { Equipo } from '@/lib/equipo/acceso';
import { SON_CUATRO, guardarHorario, leerHorario } from '@/lib/equipo/horario';
import { startRealPostgres } from './helpers';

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
