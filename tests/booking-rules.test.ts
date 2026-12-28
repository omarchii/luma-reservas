import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { setting } from '@/db/schema';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, bookingRulesSchema, getBookingRules, seedBookingRules } from '@/lib/booking/rules';
import { readAllSettings } from '@/lib/settings/service';
import { createTestDb } from './helpers/db';

describe('reglas de reservas', () => {
  it('arrancan con los valores de la spec', () => {
    expect(DEFAULT_BOOKING_RULES).toEqual({
      abreDias: 7,
      cierraMinutos: 0,
      cancelarHoras: 6,
      ilimitadoPorDia: 1,
      ilimitadoTardeGastaDia: true,
      esperaMinutosOferta: 30,
      esperaDejaDeOfrecerMinutos: 60,
      esperaSinTurnos: false,
      esperaEnsenaLugar: false,
      minutosApartado: 10,
      pausaDiasMax: 15,
      recordatorioHoras: 3,
      venceAvisoDias: 5,
      pocasClases: 2,
      metas: [1, 10, 25, 50, 75, 100],
      llegaMinutosAntes: 10,
      listaAbreMinutos: 30,
      saludDiasAtras: 2,
      sinVenirDias: 30,
      nuevaDias: 30,
      renuevaDias: 30,
      valeDesde: {},
    });
  });

  it('sin nada guardado se leen las de arranque', async () => {
    const db = await createTestDb();
    expect(await getBookingRules(db)).toEqual(DEFAULT_BOOKING_RULES);
  });

  it('cargarlas dos veces no pisa lo que ya cambió el estudio', async () => {
    const db = await createTestDb();
    expect(await seedBookingRules(db)).toBe(true);
    await db.update(setting).set({ value: { ...DEFAULT_BOOKING_RULES, cancelarHoras: 12 } }).where(eq(setting.key, BOOKING_RULES_KEY));
    expect(await seedBookingRules(db)).toBe(false);
    expect((await getBookingRules(db)).cancelarHoras).toBe(12);
  });

  it('un campo que falta en lo guardado toma su valor de arranque', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { cancelarHoras: 8 } });
    const r = await getBookingRules(db);
    expect(r.cancelarHoras).toBe(8);
    expect(r.abreDias).toBe(7);
  });

  it('si lo guardado no sirve, se usan las de arranque', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { cancelarHoras: 'seis' } });
    expect(await getBookingRules(db)).toEqual(DEFAULT_BOOKING_RULES);
  });

  it('si un solo campo guardado no sirve, solo ese toma su valor de arranque (casos de Fable del panel, 21)', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { saludDiasAtras: 0, abreDias: 999, cancelarHoras: 8 } });
    const r = await getBookingRules(db);
    expect(r.saludDiasAtras).toBe(0);
    expect(r.cancelarHoras).toBe(8);
    expect(r.abreDias).toBe(7);
    // Lo guardado que no es un objeto: todas las de arranque.
    await db.update(setting).set({ value: [1, 2] }).where(eq(setting.key, BOOKING_RULES_KEY));
    expect(await getBookingRules(db)).toEqual(DEFAULT_BOOKING_RULES);
  });

  it('quien cambie las reglas que leyó no pisa las de arranque', async () => {
    const db = await createTestDb();
    const r = await getBookingRules(db);
    r.cancelarHoras = 99;
    r.metas.push(500);
    expect(DEFAULT_BOOKING_RULES.cancelarHoras).toBe(6);
    expect(DEFAULT_BOOKING_RULES.metas).toEqual([1, 10, 25, 50, 75, 100]);
    expect(await getBookingRules(db)).toEqual(DEFAULT_BOOKING_RULES);
    // Las de arranque están congeladas: cambiarlas directo falla.
    expect(() => {
      DEFAULT_BOOKING_RULES.cancelarHoras = 1;
    }).toThrow(TypeError);
    expect(() => DEFAULT_BOOKING_RULES.metas.push(1)).toThrow(TypeError);
  });

  it('las metas quedan de menor a mayor y sin repetir', async () => {
    expect(bookingRulesSchema.parse({ metas: [50, 1, 10, 10, 25] }).metas).toEqual([1, 10, 25, 50]);
    // El tope de 12 se cuenta sin las repetidas, y cada meta llega hasta 10000.
    expect(bookingRulesSchema.parse({ metas: [...Array.from({ length: 12 }, (_, i) => i + 1), 12] }).metas).toHaveLength(12);
    expect(bookingRulesSchema.safeParse({ metas: Array.from({ length: 13 }, (_, i) => i + 1) }).success).toBe(false);
    expect(bookingRulesSchema.parse({ metas: [10000] }).metas).toEqual([10000]);
    expect(bookingRulesSchema.safeParse({ metas: [10001] }).success).toBe(false);
    const db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { metas: [100, 20, 20, 5] } });
    expect((await getBookingRules(db)).metas).toEqual([5, 20, 100]);
  });

  it('no aparecen entre los datos del estudio', async () => {
    const db = await createTestDb();
    await seedBookingRules(db);
    expect(Object.keys(await readAllSettings(db))).not.toContain(BOOKING_RULES_KEY);
  });

  it('el lugar apartado mientras paga: 10 minutos, de 5 a 20 (spec del dinero §8 y §13; spec 3b §10)', () => {
    expect(DEFAULT_BOOKING_RULES.minutosApartado).toBe(10);
    expect(bookingRulesSchema.safeParse({ minutosApartado: 4 }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ minutosApartado: 5 }).success).toBe(true);
    expect(bookingRulesSchema.safeParse({ minutosApartado: 21 }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ minutosApartado: 20 }).success).toBe(true);
  });

  it('el plazo para contar una renovación: 30 días, de 7 a 90; lo ya guardado sin él lo lee en 30 (spec 4b §7.4)', async () => {
    expect(DEFAULT_BOOKING_RULES.renuevaDias).toBe(30);
    for (const [renuevaDias, vale] of [[6, false], [7, true], [90, true], [91, false], [30.5, false]] as const) {
      expect(bookingRulesSchema.safeParse({ renuevaDias }).success, String(renuevaDias)).toBe(vale);
    }
    const db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, renuevaDias: undefined, nuevaDias: 45 } });
    expect(await getBookingRules(db)).toMatchObject({ renuevaDias: 30, nuevaDias: 45 });
  });
});
