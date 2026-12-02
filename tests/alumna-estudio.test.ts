import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { reformer, scheduleSlot } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { seedBooking } from '@/lib/booking/seed';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';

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
});
