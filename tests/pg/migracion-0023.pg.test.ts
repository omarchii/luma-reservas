import { rmSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { classSession, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { fechasCreadasDesde } from '@/lib/booking/horario-cambio';
import { addDays, studioDate, studioInstant, weekdayOf } from '@/lib/booking/time';
import { readState } from '@/lib/system-state';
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
    // Sin clases futuras no hay nada armado: el reloj arma desde hoy (caso 2 de Fable de la 2b).
    expect(await readState(db, 'reservas.clases_hasta')).toBeNull();
    const col = await db.execute<{ is_nullable: string }>(
      sql`select is_nullable from information_schema.columns where table_name = 'schedule_slot' and column_name = 'version_id'`,
    );
    expect(col.rows).toEqual([{ is_nullable: 'NO' }]);
  });
  /*
   * Caso 2 de Fable de la 2b, corregido en su revisión. El reloj de antes de la 2b ya anotaba hasta dónde estaban armadas
   * las clases (`reservas.clases_hasta`): en producción la clave ya existe y la 0023 no la toca (prueba siguiente). Lo que
   * cuida esta sentencia es una base donde el reloj nunca corrió (por ejemplo, una que solo pasó por la carga vieja del
   * horario, que creaba clases sin anotar la clave): sin ese dato, el primer paso del reloj volvería a armar desde hoy y
   * una clase futura sin renglón del horario (cancelada o movida) reviviría o tendría gemela, porque el índice del renglón
   * y la fecha no la cuida. Ahí la 0023 anota la última fecha de Cancún que ya tiene clases.
   */
  it('anota hasta dónde ya hay clases: el primer paso del reloj no vuelve a armar las fechas que ya estaban', async () => {
    const db = await baseDeAntes('antes_con_clases');
    const [coach] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id });
    // Todos los días: 08:00 y 19:00 en pie, 10:00 apagada.
    const slots: Record<string, string> = {};
    for (let w = 0; w < 7; w++) {
      for (const [t, activa] of [['08:00', true], ['10:00', false], ['19:00', true]] as const) {
        const r = await db.execute<{ id: string }>(sql`insert into schedule_slot (weekday, start_time, coach_id, active) values (${w}, ${t}, ${coach.id}, ${activa}) returning id`);
        slots[`${w} ${t}`] = r.rows[0].id;
      }
    }
    const now = new Date();
    const today = studioDate(now);
    const ultima = addDays(today, 10);
    const cancelada = addDays(today, 2);
    const movida = addDays(today, 3);
    // Lo que había armado el reloj de antes: de hoy a hoy + 10, las horas en pie de cada día.
    for (let f = today; f <= ultima; f = addDays(f, 1)) {
      for (const t of ['08:00', '19:00']) {
        let slot: string | null = slots[`${weekdayOf(f)} ${t}`];
        let inicio = studioInstant(f, t);
        let estado = 'programada';
        let movidaAt: string | null = null;
        let movidaDe: string | null = null;
        // Una cancelada que ya no tiene renglón del horario.
        if (f === cancelada && t === '08:00') [slot, estado] = [null, 'cancelada'];
        // Una movida de las 19:00 a las 20:00, también sin renglón.
        if (f === movida && t === '19:00') {
          slot = null;
          movidaDe = inicio.toISOString();
          inicio = studioInstant(f, '20:00');
          movidaAt = now.toISOString();
        }
        await db.execute(sql`
          insert into class_session (slot_id, local_date, starts_at, duration_minutes, coach_id, status, moved_at, moved_from)
          values (${slot}, ${f}, ${inicio.toISOString()}, 50, ${coach.id}, ${estado}, ${movidaAt}, ${movidaDe})`);
      }
    }
    // Una clase vieja más allá de la última armada no existe; una de ayer no cuenta.
    await db.execute(sql`
      insert into class_session (slot_id, local_date, starts_at, duration_minutes, coach_id)
      values (${slots[`${weekdayOf(addDays(today, -1))} 08:00`]}, ${addDays(today, -1)}, ${studioInstant(addDays(today, -1), '08:00').toISOString()}, 50, ${coach.id})`);

    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await readState(db, 'reservas.clases_hasta')).toBe(ultima);
    // El segundo hueco del caso: guardar un horario antes del primer paso del reloj ya ve las fechas creadas (no «solo se
    // guarda»), porque `clases_hasta` existe desde la migración.
    expect(await fechasCreadasDesde(db, addDays(today, 1))).toEqual([addDays(today, 1), addDays(today, 8)]);

    const antes = await db.select({ id: classSession.id }).from(classSession);
    const hechas = await generateSessionsIfDue(db, now);
    const nuevas = await db
      .select({ localDate: classSession.localDate, startsAt: classSession.startsAt, status: classSession.status })
      .from(classSession)
      .where(sql`${classSession.id} not in (${sql.join(antes.map((c) => sql`${c.id}`), sql`, `)})`);
    expect(nuevas).toHaveLength(hechas);
    // Ninguna clase nueva en las fechas ya armadas: ni la cancelada revive ni la movida tiene gemela.
    expect(nuevas.filter((c) => c.localDate <= ultima)).toEqual([]);
    // Lo que falta del horizonte sí se arma, después de la última fecha.
    expect(hechas).toBeGreaterThan(0);
    expect(nuevas.every((c) => c.localDate > ultima && c.status === 'programada')).toBe(true);
    const enPie = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from class_session where local_date = ${cancelada} and status = 'programada' and starts_at = ${studioInstant(cancelada, '08:00').toISOString()}`,
    );
    expect(enPie.rows[0].n).toBe(0);
  });

  // Lo de producción: el reloj de antes ya la había escrito y la 0023 la deja como está.
  it('no pisa un clases_hasta que ya existía', async () => {
    const db = await baseDeAntes('antes_con_clave');
    const [coach] = await db.insert(teamMember).values({ name: 'Cami', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id });
    const today = studioDate(new Date());
    const fecha = addDays(today, 5);
    await db.execute(sql`
      insert into class_session (local_date, starts_at, duration_minutes, coach_id)
      values (${fecha}, ${studioInstant(fecha, '08:00').toISOString()}, 50, ${coach.id})`);
    const ya = addDays(today, 12);
    await db.execute(sql`insert into system_state (key, value) values ('reservas.clases_hasta', ${JSON.stringify(ya)}::jsonb)`);
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await readState(db, 'reservas.clases_hasta')).toBe(ya);
  });
});
