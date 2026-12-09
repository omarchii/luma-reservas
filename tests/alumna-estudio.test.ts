import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { reformer, scheduleSlot, teamMember } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { seedBooking } from '@/lib/booking/seed';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';
import { at, makeSlots } from './helpers/booking';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

describe('lo que la vitrina dice del estudio', () => {
  it('con el horario de arranque: 50 minutos y 5 lugares', async () => {
    await seedBooking(db);
    expect(await loadEstudio(db)).toEqual({ minutos: 50, cupo: 5 });
  });

  it('un reformer fuera de uso baja el cupo en uno', async () => {
    await seedBooking(db);
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    expect((await loadEstudio(db)).cupo).toBe(4);
  });

  it('con duraciones distintas sale la que más se repite; en empate, la menor', async () => {
    await seedBooking(db);
    const slots = await db.select().from(scheduleSlot);
    for (const [i, s] of slots.entries()) await db.update(scheduleSlot).set({ durationMinutes: i < 20 ? 55 : 50 }).where(eq(scheduleSlot.id, s.id));
    expect((await loadEstudio(db)).minutos).toBe(55);
    for (const [i, s] of slots.entries()) await db.update(scheduleSlot).set({ durationMinutes: i % 2 ? 60 : 45 }).where(eq(scheduleSlot.id, s.id));
    expect((await loadEstudio(db)).minutos).toBe(45);
  });

  it('las horas apagadas no cuentan', async () => {
    await seedBooking(db);
    await db.update(scheduleSlot).set({ durationMinutes: 60 }).where(eq(scheduleSlot.active, true));
    const slots = await db.select().from(scheduleSlot);
    for (const [i, s] of slots.entries()) if (i < 20) await db.update(scheduleSlot).set({ active: false, durationMinutes: 30 }).where(eq(scheduleSlot.id, s.id));
    expect((await loadEstudio(db)).minutos).toBe(60);
  });

  it('sin horas activas son 50 minutos y sin reformers en uso, 0', async () => {
    expect(await loadEstudio(db)).toEqual({ minutos: 50, cupo: 0 });
  });

  it('cuenta las horas que valen esa semana, cada fecha con su versión; una que empieza después no cuenta (plan de la 2b, tarea 4)', async () => {
    const [coach] = await db.select({ id: teamMember.id }).from(teamMember).limit(1);
    await makeSlots(db, [
      { weekday: 0, startTime: '08:00', coachId: coach.id },
      { weekday: 1, startTime: '08:00', coachId: coach.id },
      // Desde el lunes 7, la mañana del lunes dura 60 y suma una hora: la semana del 30 no lo ve; la del 7, sí.
      { weekday: 0, startTime: '08:00', coachId: coach.id, durationMinutes: 60, desde: '2026-12-07' },
      { weekday: 0, startTime: '09:00', coachId: coach.id, durationMinutes: 60, desde: '2026-12-07' },
    ]);
    expect((await loadEstudio(db, at('2026-11-30', '10:00'))).minutos).toBe(50);
    expect((await loadEstudio(db, at('2026-12-07', '10:00'))).minutos).toBe(60);
  });
});
