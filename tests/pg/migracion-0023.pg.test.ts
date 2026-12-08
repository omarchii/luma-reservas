import { rmSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { classSession, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { studioInstant } from '@/lib/booking/time';
import { DESDE_SIEMPRE, turnoDe } from '@/lib/booking/turno';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * El paso de datos de la 0023 (plan de la 2b, tarea 2) con Postgres real y sus bordes. El SQL parte mañana y tarde
 * comparando el texto 'HH:MM' contra '14:00'; aquí se ve que da lo mismo que `turnoDe` en 00:00, 13:59, 14:00, 14:01 y
 * 23:59, que una hora apagada también recibe versión, y que una base sin horas no crea ninguna. Cada caso usa su propia
 * base del mismo servidor, migrada hasta la 0022, con datos metidos con SQL suelto (el esquema de antes) y luego la 0023.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let dir: string;
const abiertas: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
  dir = carpetaAntesDe('panel-ajustes');
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  rmSync(dir, { recursive: true, force: true });
});

/** Una base nueva en el mismo servidor, con las migraciones de antes de la 0023. */
async function baseDeAntes(nombre: string): Promise<Db> {
  await ctx.db.execute(sql.raw(`create database "${nombre}"`));
  const db = createDb(ctx.url.replace(/\/luma$/, `/${nombre}`));
  abiertas.push(db);
  await migrate(db, { migrationsFolder: dir });
  return db;
}

describe('la 0023 con Postgres real', () => {
  it('parte mañana y tarde como turnoDe en los bordes, también el domingo y en las horas apagadas', async () => {
    const db = await baseDeAntes('antes_con_horas');
    // `team_member` no cambia con esta migración: se puede insertar con el esquema de hoy.
    const [coach] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id });
    const ids: Record<string, string> = {};
    const hora = async (clave: string, weekday: number, time: string, activa = true) => {
      const r = await db.execute<{ id: string }>(
        sql`insert into schedule_slot (weekday, start_time, coach_id, active) values (${weekday}, ${time}, ${coach.id}, ${activa}) returning id`,
      );
      ids[clave] = r.rows[0].id;
    };
    // Lunes (0): los cinco bordes. Martes (1): solo una tarde. Domingo (6): una apagada en la mañana y una tarde.
    for (const t of ['00:00', '13:59', '14:00', '14:01', '23:59']) await hora(`lunes ${t}`, 0, t);
    await hora('martes 14:01', 1, '14:01');
    await hora('domingo 13:59', 6, '13:59', false);
    await hora('domingo 14:00', 6, '14:00');
    // Una clase movida y una quieta: solo la movida queda ajustada, con su `moved_at` exacto.
    const movidaAt = new Date('2026-11-21T18:00:00.123Z');
    const clase = async (slot: string, date: string, time: string, movida: Date | null) => {
      const r = await db.execute<{ id: string }>(sql`
        insert into class_session (slot_id, local_date, starts_at, duration_minutes, coach_id, moved_at)
        values (${slot}, ${date}, ${studioInstant(date, time).toISOString()}, 50, ${coach.id}, ${movida?.toISOString() ?? null})
        returning id`);
      return r.rows[0].id;
    };
    const movida = await clase(ids['lunes 13:59'], '2026-11-30', '12:30', movidaAt);
    const quieta = await clase(ids['lunes 14:00'], '2026-11-30', '14:00', null);

    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });

    const versiones = await db.select().from(scheduleVersion).orderBy(scheduleVersion.weekday, scheduleVersion.turno);
    expect(versiones.map((v) => [v.weekday, v.turno, v.desde, v.createdBy])).toEqual([
      [0, 'manana', DESDE_SIEMPRE, null],
      [0, 'tarde', DESDE_SIEMPRE, null],
      [1, 'tarde', DESDE_SIEMPRE, null],
      [6, 'manana', DESDE_SIEMPRE, null],
      [6, 'tarde', DESDE_SIEMPRE, null],
    ]);

    const horas = await db
      .select({ id: scheduleSlot.id, weekday: scheduleSlot.weekday, startTime: scheduleSlot.startTime, active: scheduleSlot.active, versionId: scheduleSlot.versionId, vWeekday: scheduleVersion.weekday, vTurno: scheduleVersion.turno })
      .from(scheduleSlot)
      .innerJoin(scheduleVersion, eq(scheduleVersion.id, scheduleSlot.versionId));
    expect(horas).toHaveLength(8);
    for (const h of horas) expect([h.vWeekday, h.vTurno], `${h.weekday} ${h.startTime}`).toEqual([h.weekday, turnoDe(h.startTime)]);
    const de = (clave: string) => horas.find((h) => h.id === ids[clave])!;
    expect(['00:00', '13:59', '14:00', '14:01', '23:59'].map((t) => de(`lunes ${t}`).vTurno)).toEqual(['manana', 'manana', 'tarde', 'tarde', 'tarde']);
    expect(de('lunes 00:00').versionId).toBe(de('lunes 13:59').versionId);
    expect(new Set(['14:00', '14:01', '23:59'].map((t) => de(`lunes ${t}`).versionId)).size).toBe(1);
    expect(de('domingo 13:59')).toMatchObject({ active: false, vWeekday: 6, vTurno: 'manana' });
    expect(de('domingo 14:00')).toMatchObject({ active: true, vWeekday: 6, vTurno: 'tarde' });

    const clases = await db.select({ id: classSession.id, ajustadaAt: classSession.ajustadaAt, movedAt: classSession.movedAt }).from(classSession);
    expect(clases.find((c) => c.id === movida)!.ajustadaAt).toEqual(movidaAt);
    expect(clases.find((c) => c.id === quieta)!.ajustadaAt).toBeNull();
  });

  it('una base sin horas no crea versiones y version_id queda no nula', async () => {
    const db = await baseDeAntes('antes_sin_horas');
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await db.select().from(scheduleVersion)).toHaveLength(0);
    const col = await db.execute<{ is_nullable: string }>(
      sql`select is_nullable from information_schema.columns where table_name = 'schedule_slot' and column_name = 'version_id'`,
    );
    expect(col.rows).toEqual([{ is_nullable: 'NO' }]);
  });
});
