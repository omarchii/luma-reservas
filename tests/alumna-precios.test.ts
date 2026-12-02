import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { booking, packageType } from '@/db/schema';
import { formatMXN, hasTakenClass, loadPlans, planFrom, trialPrice } from '@/lib/alumna/precios';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const tipo = { id: 't', key: '8', name: '8 clases', subtitle: '', priceCents: 145000, classes: 8, validityDays: 30, isTrial: false, recommended: false };

describe('los precios', () => {
  it('en pesos, sin centavos', () => {
    expect(formatMXN(145000)).toBe('$1,450');
    expect(formatMXN(15000)).toBe('$150');
    expect(formatMXN(340000)).toBe('$3,400');
  });

  it('un paquete de varias clases dice cuánto sale cada una', () => {
    expect(planFrom(tipo)).toEqual({ id: 't', key: '8', name: '8 clases', price: '$1,450', mi: '$181 por clase', lines: ['8 clases de Reformer', 'Vigencia 30 días'], recommended: false, trial: false });
    expect(planFrom({ ...tipo, name: '16 clases', priceCents: 265000, classes: 16, validityDays: 45 }).mi).toBe('$166 por clase');
  });

  it('una sola clase y el Ilimitado, con su texto', () => {
    expect(planFrom({ ...tipo, key: 'muestra', name: 'Clase muestra', subtitle: 'Tu primera clase, una sola vez', priceCents: 15000, classes: 1, isTrial: true })).toMatchObject({
      mi: 'Tu primera clase, una sola vez',
      lines: ['1 clase de Reformer'],
      trial: true,
    });
    expect(planFrom({ ...tipo, key: 'ilimitado', name: 'Ilimitado', subtitle: 'Una clase por día', priceCents: 340000, classes: null })).toMatchObject({ mi: 'Una clase por día', lines: ['Clases ilimitadas', 'Vigencia 30 días'] });
  });

  it('lo que ya dice abajo del precio no se repite en las palomitas', () => {
    expect(planFrom({ ...tipo, key: 'ilimitado', name: 'Ilimitado', priceCents: 340000, classes: null })).toMatchObject({ mi: 'Clases ilimitadas', lines: ['Vigencia 30 días'] });
    expect(planFrom({ ...tipo, key: 'suelta', name: 'Clase suelta', priceCents: 20000, classes: 1 })).toMatchObject({ mi: 'Vigencia 30 días', lines: ['1 clase de Reformer'] });
  });

  it('un día de vigencia, en singular', () => {
    expect(planFrom({ ...tipo, validityDays: 1 }).lines).toEqual(['8 clases de Reformer', 'Vigencia 1 día']);
    expect(planFrom({ ...tipo, classes: 1, validityDays: 1 }).mi).toBe('Vigencia 1 día');
  });

  it('sin clases o sin precio no inventa un precio por clase', () => {
    expect(planFrom({ ...tipo, classes: 0 })).toMatchObject({ price: '$1,450', mi: 'Vigencia 30 días', lines: [] });
    expect(planFrom({ ...tipo, classes: 0, subtitle: 'Solo hoy' })).toMatchObject({ mi: 'Solo hoy', lines: ['Vigencia 30 días'] });
    const gratis = planFrom({ ...tipo, priceCents: 0, classes: 0 });
    expect(gratis.price).toBe('$0');
    expect(`${gratis.mi} ${gratis.lines.join(' ')}`).not.toMatch(/NaN|∞/);
    expect(planFrom({ ...tipo, classes: -2 }).mi).toBe('Vigencia 30 días');
  });

  it('salen los que se enseñan, en su orden, y la clase muestra solo si se pide', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    expect((await loadPlans(db, { trial: true })).map((p) => p.name)).toEqual(['Clase muestra', '12 clases', '3 clases', 'Ilimitado']);
    expect((await loadPlans(db, { trial: false })).map((p) => p.name)).toEqual(['12 clases', '3 clases', 'Ilimitado']);
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    expect((await loadPlans(db, { trial: false })).map((p) => p.name)).toEqual(['12 clases', 'Ilimitado']);
    expect(await trialPrice(db)).toBe('$150');
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, 'muestra'));
    expect(await trialPrice(db)).toBeNull();
  });

  it('ya tomó clase quien reservó o tuvo clase muestra', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const now = at('2026-11-30', '07:12');
    const sofia = await makeStudent(db);
    expect(await hasTakenClass(db, sofia)).toBe(false);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
    expect(await hasTakenClass(db, sofia)).toBe(false);
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-11-30', '10:00') }, now);
    expect(await hasTakenClass(db, sofia)).toBe(true);
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, now);
    expect(await hasTakenClass(db, ana)).toBe(true);
  });

  it('la reserva cancelada a tiempo no cuenta; la cancelada tarde sí, y la de otra alumna no', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const now = at('2026-11-30', '07:12');
    const reservaDe = async (name: string, time: string) => {
      const id = await makeStudent(db, name);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, now);
      await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, '2026-11-30', time) }, now);
      return id;
    };
    const sofia = await reservaDe('Sofía', '10:00');
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.studentId, sofia));
    expect(await hasTakenClass(db, sofia)).toBe(false);
    const ana = await reservaDe('Ana', '18:00');
    await db.update(booking).set({ status: 'cancelada_tarde' }).where(eq(booking.studentId, ana));
    expect(await hasTakenClass(db, ana)).toBe(true);
    await reservaDe('Lucía', '19:00');
    const mar = await makeStudent(db, 'Mar');
    expect(await hasTakenClass(db, mar)).toBe(false);
  });
});
