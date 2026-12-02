import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { packageType } from '@/db/schema';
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
      lines: ['1 clase de Reformer', 'Tu primera clase, una sola vez'],
      trial: true,
    });
    expect(planFrom({ ...tipo, key: 'ilimitado', name: 'Ilimitado', subtitle: 'Una clase por día', priceCents: 340000, classes: null })).toMatchObject({ mi: 'Una clase por día', lines: ['Clases ilimitadas', 'Vigencia 30 días'] });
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
});
