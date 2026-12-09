import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, packageType, reformer, scheduleSlot, scheduleVersion, setting } from '@/db/schema';
import { generateSessions } from '@/lib/booking/clock';
import { BOOKING_RULES_KEY } from '@/lib/booking/rules';
import { SEED_PACKAGE_TYPES, SEED_SCHEDULE } from '@/lib/booking/seed-data';
import { seedBooking } from '@/lib/booking/seed';
import { DESDE_SIEMPRE, turnoDe } from '@/lib/booking/turno';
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

  it('el horario es el real: 8 a 10 AM y 6 a 8 PM, el viernes sin 8 PM y el sábado sin tarde', () => {
    expect(Object.keys(SEED_SCHEDULE)).toEqual(['08:00', '09:00', '10:00', '18:00', '19:00', '20:00']);
    const instructoras = SEED_TEAM.filter((t) => t.kind === 'instructora').map((t) => t.name);
    for (const [time, coaches] of Object.entries(SEED_SCHEDULE)) {
      expect(coaches, time).toHaveLength(6);
      for (const name of coaches) if (name) expect(instructoras, `${time}: ${name}`).toContain(name);
    }
    // Lunes es el 0 y sábado el 5. Sin clase: null.
    expect(SEED_SCHEDULE['20:00'][4]).toBeNull();
    for (const time of ['18:00', '19:00', '20:00']) expect(SEED_SCHEDULE[time][5], time).toBeNull();
    expect(Object.values(SEED_SCHEDULE).flat().filter(Boolean)).toHaveLength(32);
  });

  it('cada turno lo da una sola coach, como en el estudio', () => {
    for (let day = 0; day < 6; day++) {
      for (const turno of [['08:00', '09:00', '10:00'], ['18:00', '19:00', '20:00']]) {
        const names = new Set(turno.map((time) => SEED_SCHEDULE[time][day]).filter(Boolean));
        expect(names.size, `día ${day}, desde las ${turno[0]}`).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('pnpm reservas:cargar', () => {
  it('la primera vez pone reformers, paquetes, horario y reglas', async () => {
    expect(await seedBooking(db)).toEqual({ rules: true, reformers: 5, types: 6, slots: 32 });
    expect((await db.select().from(reformer)).map((r) => r.number).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(await db.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY))).toHaveLength(1);
    const ocho = await db.select().from(scheduleSlot).where(eq(scheduleSlot.startTime, '08:00'));
    expect(ocho.map((s) => s.weekday).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(await db.select().from(scheduleSlot).where(eq(scheduleSlot.startTime, '07:00'))).toHaveLength(0);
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
    expect(await db.select().from(scheduleSlot)).toHaveLength(31);
  });

  it('el horario de arranque queda en versiones «desde siempre», una por día y turno', async () => {
    await seedBooking(db);
    const versiones = await db.select().from(scheduleVersion);
    // Lunes a viernes, mañana y tarde (10), y el sábado solo la mañana.
    expect(versiones).toHaveLength(11);
    expect(versiones.every((v) => v.desde === DESDE_SIEMPRE && v.createdBy === null)).toBe(true);
    const horas = await db.select({ weekday: scheduleSlot.weekday, startTime: scheduleSlot.startTime, versionId: scheduleSlot.versionId }).from(scheduleSlot);
    expect(horas).toHaveLength(32);
    for (const h of horas) {
      const v = versiones.find((x) => x.id === h.versionId)!;
      expect([v.weekday, v.turno], `${h.weekday} ${h.startTime}`).toEqual([h.weekday, turnoDe(h.startTime)]);
    }
  });

  it('con el horario cargado, el reloj crea las clases de hoy a hoy + abreDias + 7 (14 días)', async () => {
    await seedBooking(db);
    // Lunes 23 de noviembre, 10:00 AM: de hoy quedan las 3 de la tarde; el resto de la semana (martes a jueves 6,
    // viernes 5, sábado 3), una semana entera (32) y el lunes 7 completo (6).
    expect(await generateSessions(db, at('2026-11-23', '10:00'))).toBe(3 + 26 + 32 + 6);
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
