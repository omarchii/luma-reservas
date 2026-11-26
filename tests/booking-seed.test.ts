import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, packageType, reformer, scheduleSlot, setting } from '@/db/schema';
import { generateSessions } from '@/lib/booking/clock';
import { BOOKING_RULES_KEY } from '@/lib/booking/rules';
import { SEED_PACKAGE_TYPES, SEED_SCHEDULE } from '@/lib/booking/seed-data';
import { seedBooking } from '@/lib/booking/seed';
import { seedContent } from '@/lib/content/seed';
import { SEED_TEAM } from '@/lib/content/seed-data';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';
import { at } from './helpers/booking';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

describe('los datos reales', () => {
  it('los precios y vigencias son los de la página', () => {
    expect(SEED_PACKAGE_TYPES.map((t) => [t.key, t.priceCents / 100, t.classes, t.validityDays])).toEqual([
      ['muestra', 150, 1, 30],
      ['suelta', 200, 1, 30],
      ['8', 1450, 8, 30],
      ['12', 2100, 12, 30],
      ['16', 2650, 16, 45],
      ['ilimitado', 3400, null, 30],
    ]);
    expect(SEED_PACKAGE_TYPES.filter((t) => t.recommended).map((t) => t.key)).toEqual(['12']);
    expect(SEED_PACKAGE_TYPES.filter((t) => t.isTrial).map((t) => t.key)).toEqual(['muestra']);
  });

  it('el horario es de lunes a sábado, 7 a 10 AM y 6 a 8 PM, con coaches que están en el equipo', () => {
    expect(Object.keys(SEED_SCHEDULE)).toEqual(['07:00', '08:00', '09:00', '10:00', '18:00', '19:00', '20:00']);
    const instructoras = SEED_TEAM.filter((t) => t.kind === 'instructora').map((t) => t.name);
    for (const [time, coaches] of Object.entries(SEED_SCHEDULE)) {
      expect(coaches, time).toHaveLength(6);
      for (const name of coaches) expect(instructoras, `${time}: ${name}`).toContain(name);
    }
  });
});

describe('pnpm reservas:cargar', () => {
  it('la primera vez pone reformers, paquetes, horario y reglas', async () => {
    expect(await seedBooking(db)).toEqual({ rules: true, reformers: 5, types: 6, slots: 42 });
    expect((await db.select().from(reformer)).map((r) => r.number).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(await db.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY))).toHaveLength(1);
    const lunes7 = await db.select().from(scheduleSlot).where(eq(scheduleSlot.startTime, '07:00'));
    expect(lunes7.map((s) => s.weekday).sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('la segunda vez no agrega nada ni pisa lo que cambió el estudio', async () => {
    await seedBooking(db);
    await db.update(packageType).set({ priceCents: 220000 }).where(eq(packageType.key, '12'));
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    const [slot] = await db.select().from(scheduleSlot).limit(1);
    await db.delete(scheduleSlot).where(eq(scheduleSlot.id, slot.id));
    expect(await seedBooking(db)).toEqual({ rules: false, reformers: 0, types: 0, slots: 0 });
    expect((await db.select().from(packageType).where(eq(packageType.key, '12')))[0].priceCents).toBe(220000);
    expect((await db.select().from(reformer).where(eq(reformer.number, 5)))[0].inUse).toBe(false);
    expect(await db.select().from(scheduleSlot)).toHaveLength(41);
  });

  it('con el horario cargado, el reloj crea las clases de 14 días', async () => {
    await seedBooking(db);
    // Lunes 23 de noviembre, 10:00 AM: de hoy quedan las 3 de la tarde; luego 5 días, una semana entera y el lunes 7.
    expect(await generateSessions(db, at('2026-11-23', '10:00'))).toBe(3 + 5 * 7 + 6 * 7 + 7);
    expect(await db.select().from(classSession).where(eq(classSession.localDate, '2026-11-29'))).toHaveLength(0);
  });
});

describe('sin el equipo cargado', () => {
  it('avisa qué falta en vez de cargar un horario a medias', async () => {
    const vacia = await createTestDb();
    await expect(seedBooking(vacia)).rejects.toThrow(
      'No encontré a "Mary Tere" en el equipo. Revisa que su ficha exista con ese nombre; en una base nueva, corre primero pnpm db:seed.',
    );
    expect(await vacia.select().from(reformer)).toHaveLength(0);
  });
});
