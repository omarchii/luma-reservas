import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import type * as schema from '@/db/schema';
import { classSession, diaAbierto, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { studioInstant } from '@/lib/booking/time';
import { DESDE_SIEMPRE, turnoDe } from '@/lib/booking/turno';
import { createTestDb } from './helpers/db';
import { makeClass, makeStudio } from './helpers/booking';

const CARPETA = path.join(process.cwd(), 'drizzle');
type Journal = { entries: { idx: number; tag: string; when: number }[] } & Record<string, unknown>;

/** El código de Postgres de un error (Drizzle lo envuelve en «Failed query: …»: el de Postgres viene en `cause`). */
const codigo = (q: PromiseLike<unknown>) =>
  Promise.resolve(q).then(
    () => null,
    (err: { code?: string; cause?: { code?: string } }) => err.cause?.code ?? err.code ?? null,
  );

/**
 * Una carpeta con las migraciones de antes de `panel-ajustes`: la base queda como está hoy en producción. El migrador de
 * Drizzle corre todas las del `_journal.json` más nuevas que la última aplicada; con la carpeta de verdad, después, solo
 * corre esta (y las que vengan detrás).
 */
function carpetaAntes(): string {
  const journal = JSON.parse(readFileSync(path.join(CARPETA, 'meta', '_journal.json'), 'utf-8')) as Journal;
  const hasta = journal.entries.findIndex((e) => e.tag.endsWith('_panel-ajustes'));
  if (hasta < 1) throw new Error('No encontré la migración panel-ajustes en drizzle/meta/_journal.json');
  const dir = mkdtempSync(path.join(tmpdir(), 'luma-antes-ajustes-'));
  mkdirSync(path.join(dir, 'meta'));
  const antes = journal.entries.slice(0, hasta);
  writeFileSync(path.join(dir, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries: antes }));
  for (const e of antes) copyFileSync(path.join(CARPETA, `${e.tag}.sql`), path.join(dir, `${e.tag}.sql`));
  return dir;
}

describe('la migración panel-ajustes con datos de antes', () => {
  let db: Db;
  let dir: string;
  let coachId: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    dir = carpetaAntes();
    db = createDb('pglite:memory');
    const lite = db as unknown as PgliteDatabase<typeof schema>;
    await migrate(lite, { migrationsFolder: dir });
    // `team_member` no cambia con esta migración: se puede insertar con el esquema de hoy.
    const [coach] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id });
    coachId = coach.id;
    // Horas y clases con el esquema de antes (SQL suelto: todavía no existen `version_id` ni las columnas nuevas).
    const hora = async (clave: string, weekday: number, time: string, o: { duracion?: number; activa?: boolean } = {}) => {
      const r = await db.execute<{ id: string }>(
        sql`insert into schedule_slot (weekday, start_time, coach_id, duration_minutes, active) values (${weekday}, ${time}, ${coachId}, ${o.duracion ?? 50}, ${o.activa ?? true}) returning id`,
      );
      ids[clave] = r.rows[0].id;
    };
    await hora('lunes8', 0, '08:00');
    await hora('lunes9', 0, '09:00');
    await hora('lunes18', 0, '18:00', { duracion: 55 });
    await hora('miercoles1330', 2, '13:30', { activa: false });
    await hora('sabado14', 5, '14:00');
    const clase = async (clave: string, slot: string, date: string, time: string, o: { movida?: Date; cancelada?: boolean } = {}) => {
      const r = await db.execute<{ id: string }>(sql`
        insert into class_session (slot_id, local_date, starts_at, duration_minutes, coach_id, status, cancelled_at, moved_at, moved_from)
        values (${slot}, ${date}, ${studioInstant(date, time).toISOString()}, 50, ${coachId}, ${o.cancelada ? 'cancelada' : 'programada'},
          ${o.cancelada ? new Date('2026-11-20T15:00:00Z').toISOString() : null}, ${o.movida?.toISOString() ?? null},
          ${o.movida ? studioInstant(date, '08:00').toISOString() : null})
        returning id`);
      ids[clave] = r.rows[0].id;
    };
    await clase('movida', ids.lunes8, '2026-11-30', '09:30', { movida: new Date('2026-11-21T18:00:00Z') });
    await clase('quieta', ids.lunes9, '2026-11-30', '09:00');
    await clase('cancelada', ids.lunes18, '2026-11-30', '18:00', { cancelada: true });
    await migrate(lite, { migrationsFolder: CARPETA });
  }, 120_000);

  afterAll(async () => {
    await closeDb(db);
    rmSync(dir, { recursive: true, force: true });
  });

  it('crea una versión «desde siempre» por día y turno que tenía horas, con el corte a las 14:00', async () => {
    const versiones = await db.select().from(scheduleVersion).orderBy(scheduleVersion.weekday, scheduleVersion.turno);
    expect(versiones.map((v) => [v.weekday, v.turno, v.desde, v.createdBy])).toEqual([
      [0, 'manana', DESDE_SIEMPRE, null],
      [0, 'tarde', DESDE_SIEMPRE, null],
      [2, 'manana', DESDE_SIEMPRE, null],
      [5, 'tarde', DESDE_SIEMPRE, null],
    ]);
  });

  it('cada hora queda en la versión de su día y su turno, con su duración y si estaba apagada', async () => {
    const horas = await db
      .select({ id: scheduleSlot.id, weekday: scheduleSlot.weekday, startTime: scheduleSlot.startTime, durationMinutes: scheduleSlot.durationMinutes, active: scheduleSlot.active, versionId: scheduleSlot.versionId, vWeekday: scheduleVersion.weekday, vTurno: scheduleVersion.turno })
      .from(scheduleSlot)
      .innerJoin(scheduleVersion, eq(scheduleVersion.id, scheduleSlot.versionId));
    expect(horas).toHaveLength(5);
    for (const h of horas) expect([h.vWeekday, h.vTurno], h.startTime).toEqual([h.weekday, turnoDe(h.startTime)]);
    const de = (clave: string) => horas.find((h) => h.id === ids[clave])!;
    // Las dos de la mañana del lunes comparten versión; la de la tarde, no.
    expect(de('lunes8').versionId).toBe(de('lunes9').versionId);
    expect(de('lunes18').versionId).not.toBe(de('lunes8').versionId);
    expect(de('lunes18')).toMatchObject({ durationMinutes: 55, active: true, vTurno: 'tarde' });
    expect(de('miercoles1330')).toMatchObject({ active: false, vTurno: 'manana' });
    expect(de('sabado14')).toMatchObject({ vTurno: 'tarde' });
  });

  it('ya no hay horas sin versión', async () => {
    expect(await codigo(db.execute(sql`insert into schedule_slot (weekday, start_time, coach_id) values (1, '08:00', ${coachId})`))).toBe('23502');
  });

  it('las clases ya movidas quedan ajustadas; ninguna es extra ni dice quién ni cómo se canceló', async () => {
    const clases = await db.select().from(classSession);
    const de = (clave: string) => clases.find((c) => c.id === ids[clave])!;
    expect(de('movida').ajustadaAt).not.toBeNull();
    expect(de('movida').ajustadaAt).toEqual(de('movida').movedAt);
    expect(de('quieta').ajustadaAt).toBeNull();
    expect(de('cancelada')).toMatchObject({ status: 'cancelada', ajustadaAt: null });
    for (const c of clases) expect(c).toMatchObject({ extra: false, cancelledBy: null, cancelOrigen: null, avisoCoachAt: null });
    // Las clases siguen con su hora de horario.
    expect(de('quieta').slotId).toBe(ids.lunes9);
  });
});

describe('las tablas nuevas', () => {
  it('la misma hora cabe en dos versiones, pero no dos veces en la misma; una versión por día, turno y fecha', async () => {
    const t = await createTestDb();
    const { coachId } = await makeStudio(t);
    const [v1] = await t.insert(scheduleVersion).values({ weekday: 0, turno: 'tarde', desde: DESDE_SIEMPRE }).returning();
    const [v2] = await t.insert(scheduleVersion).values({ weekday: 0, turno: 'tarde', desde: '2026-12-07' }).returning();
    await t.insert(scheduleSlot).values({ versionId: v1.id, weekday: 0, startTime: '18:00', coachId });
    await t.insert(scheduleSlot).values({ versionId: v2.id, weekday: 0, startTime: '18:00', coachId });
    expect(await codigo(t.insert(scheduleSlot).values({ versionId: v1.id, weekday: 0, startTime: '18:00', coachId }))).toBe('23505');
    expect(await codigo(t.insert(scheduleVersion).values({ weekday: 0, turno: 'tarde', desde: '2026-12-07' }))).toBe('23505');
    expect(await codigo(t.insert(scheduleVersion).values({ weekday: 7, turno: 'tarde', desde: '2026-12-14' }))).toBe('23514');
    expect(await codigo(t.insert(scheduleVersion).values({ weekday: 0, turno: 'noche' as never, desde: '2026-12-14' }))).toBe('23514');
    // Borrar una versión borra sus horas.
    await t.delete(scheduleVersion).where(eq(scheduleVersion.id, v2.id));
    expect((await t.select().from(scheduleSlot)).map((s) => s.versionId)).toEqual([v1.id]);
  });

  it('un día se abre una sola vez; el origen de una cancelación es uno de la lista', async () => {
    const t = await createTestDb();
    const studio = await makeStudio(t);
    await t.insert(diaAbierto).values({ localDate: '2026-12-03' });
    expect(await codigo(t.insert(diaAbierto).values({ localDate: '2026-12-03' }))).toBe('23505');
    expect(await t.select().from(diaAbierto)).toMatchObject([{ localDate: '2026-12-03', lote: null, por: null }]);
    const id = await makeClass(t, studio, '2026-12-03', '08:00');
    const [nueva] = await t.select().from(classSession).where(eq(classSession.id, id));
    expect(nueva).toMatchObject({ extra: false, ajustadaAt: null, cancelledBy: null, cancelOrigen: null, avisoCoachAt: null });
    for (const origen of ['clase', 'dia', 'manana', 'tarde', 'horario'] as const) {
      await t.update(classSession).set({ cancelOrigen: origen }).where(eq(classSession.id, id));
    }
    expect(await codigo(t.update(classSession).set({ cancelOrigen: 'semana' as never }).where(eq(classSession.id, id)))).toBe('23514');
  });
});

describe('mañana y tarde', () => {
  it('se parten a las 14:00', () => {
    expect(['00:00', '08:00', '13:59'].map(turnoDe)).toEqual(['manana', 'manana', 'manana']);
    expect(['14:00', '18:00', '23:30'].map(turnoDe)).toEqual(['tarde', 'tarde', 'tarde']);
  });
});
