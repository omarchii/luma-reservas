import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { booking } from '@/db/schema';
import { caminoTexto, loadRail } from '@/lib/alumna/rail';
import { loadSaldo, saldoFichas, saldoResumen, saldoTexto } from '@/lib/alumna/saldo';
import { book } from '@/lib/booking/book';
import type { PackageView } from '@/lib/booking/decide';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-30', balance: 7, pauses: [], followsId: null, validityDays: 59, ...o });
const HOY = '2026-11-30';

describe('el saldo', () => {
  it('sin paquetes, nunca ha tenido', () => {
    expect(saldoResumen([], HOY)).toEqual({ kind: 'nunca' });
  });

  it('con un paquete: lo que queda, de cuántas y cuándo vence', () => {
    expect(saldoResumen([pkg({})], HOY)).toEqual({ kind: 'clases', quedan: 7, de: 8, vence: '2026-12-30' });
  });

  it('con varios: la suma y el vencimiento más cercano, sin «de N»', () => {
    expect(saldoResumen([pkg({}), pkg({ id: 'p2', classes: 12, balance: 2, expiresOn: '2026-12-10' })], HOY)).toEqual({ kind: 'clases', quedan: 9, de: null, vence: '2026-12-10' });
  });

  it('el Ilimitado vigente manda', () => {
    expect(saldoResumen([pkg({}), pkg({ id: 'p2', classes: null, balance: 0, expiresOn: '2026-12-20' })], HOY)).toEqual({ kind: 'ilimitado', vence: '2026-12-20' });
  });

  it('vencido o sin clases, se terminó', () => {
    expect(saldoResumen([pkg({ expiresOn: '2026-11-20' })], HOY)).toEqual({ kind: 'terminado' });
    expect(saldoResumen([pkg({ balance: 0 })], HOY)).toEqual({ kind: 'terminado' });
  });

  it('el día que vence todavía cuenta, y una pausa no le quita clases', () => {
    expect(saldoResumen([pkg({ expiresOn: HOY })], HOY)).toEqual({ kind: 'clases', quedan: 7, de: 8, vence: HOY });
    expect(saldoResumen([pkg({ pauses: [{ from: '2026-11-28', to: '2026-12-05' }] })], HOY)).toEqual({ kind: 'clases', quedan: 7, de: 8, vence: '2026-12-30' });
  });

  it('con un Ilimitado en fila detrás de su paquete de 12, dice las clases del 12 (regla 1)', () => {
    const doce = pkg({ id: 'p1', classes: 12, balance: 7, expiresOn: '2026-12-20' });
    const ili = pkg({ id: 'p2', classes: null, balance: 0, startsOn: '2026-12-21', expiresOn: '2027-01-20', followsId: 'p1' });
    expect(saldoResumen([doce, ili], HOY)).toEqual({ kind: 'clases', quedan: 7, de: 12, vence: '2026-12-20' });
    // Ya empezado (no en fila), el Ilimitado manda.
    expect(saldoResumen([doce, { ...ili, startsOn: HOY }], HOY)).toEqual({ kind: 'ilimitado', vence: '2027-01-20' });
  });

  it('con un 12 en fila detrás de otro, suma las clases de los dos (decisión 4 del 2026-12-04)', () => {
    const uno = pkg({ id: 'p1', classes: 8, balance: 3, expiresOn: '2026-12-20' });
    const dos = pkg({ id: 'p2', classes: 12, balance: 12, startsOn: '2026-12-21', expiresOn: '2027-01-20', followsId: 'p1' });
    expect(saldoResumen([uno, dos], HOY)).toEqual({ kind: 'clases', quedan: 15, de: null, vence: '2026-12-20' });
  });

  it.each([
    [{ kind: 'clases', quedan: 7, de: 8, vence: '2026-12-30' }, { big: 7, title: 'clases te quedan', sub: 'de 8 · vence 30 dic' }],
    [{ kind: 'clases', quedan: 1, de: null, vence: '2026-12-10' }, { big: 1, title: 'clase te queda', sub: 'vence 10 dic' }],
    [{ kind: 'ilimitado', vence: '2026-12-20' }, { big: '∞', title: 'Ilimitado', sub: 'vence 20 dic' }],
    [{ kind: 'terminado' }, { big: 0, title: 'clases te quedan', sub: 'Se terminó' }],
    [{ kind: 'nunca' }, { big: 0, title: 'Aún sin paquete', sub: 'Elige el tuyo', sinNumero: true }],
  ] as const)('%j se dice %j', (saldo, texto) => {
    expect(saldoTexto(saldo)).toEqual(texto);
  });

  it('se lee de la base', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const sofia = await makeStudent(db);
    const now = at('2026-11-30', '07:12');
    expect(await loadSaldo(db, sofia, now)).toEqual({ kind: 'nunca' });
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
    expect(await loadSaldo(db, sofia, now)).toEqual({ kind: 'clases', quedan: 12, de: 12, vence: '2026-12-30' });
  });
});

describe('la columna derecha', () => {
  it.each([
    [0, 'Te falta 1 para llegar a tu primera meta.'],
    [1, '¡Llegaste a 1 clase! Tu siguiente meta: 10.'],
    [7, 'Te faltan 3 para llegar a 10.'],
    [9, 'Te falta 1 para llegar a 10.'],
    [10, '¡Llegaste a 10 clases! Tu siguiente meta: 25.'],
    [100, '¡Llegaste a 100 clases! ¡Qué constancia!'],
    [120, 'Más de 100 clases. ¡Qué constancia!'],
  ])('Tu camino con %i', (n, texto) => {
    expect(caminoTexto(n, [1, 10, 25, 50, 75, 100])).toBe(texto);
  });

  it('con la primera meta mayor a 1 y ninguna clase, dice «primera meta» con lo que falta', () => {
    expect(caminoTexto(0, [5, 10])).toBe('Te faltan 5 para llegar a tu primera meta.');
  });

  it('tu próxima clase, cuántas más esta semana y cuántas has tomado', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const sofia = await makeStudent(db);
    const now = at('2026-11-30', '07:12');
    expect(await loadRail(db, sofia, now, { storage: { url: (k) => k } })).toMatchObject({ proxima: null, mas: 0, tomadas: 0, metas: [1, 10, 25, 50, 75, 100] });

    const carla = await makeStudent(db, 'Carla');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
    await grantPackage(db, SISTEMA, { studentId: carla, typeKey: '12' }, now);
    const reservarPara = async (quien: string, date: string, time: string) => book(db, alumna(quien), { studentId: quien, classId: await makeClass(db, studio, date, time) }, now);
    const reservar = (date: string, time: string) => reservarPara(sofia, date, time);
    const hoy = await reservar('2026-11-30', '10:00');
    await reservar('2026-12-02', '09:00');
    await reservar('2026-12-05', '08:00');
    // Hoy + 7: ya se puede reservar (regla 3 del 2a), pero no es de esta semana.
    await reservar('2026-12-07', '08:00');
    const antes = await reservar('2026-11-30', '08:00');
    await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, antes.bookingId));

    // Lo que no cuenta. Su reserva cancelada: sería la próxima y una más esta semana.
    const cancelada = await reservar('2026-11-30', '09:00');
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, cancelada.bookingId));
    // Las de otra alumna: una reserva antes de la suya de hoy, otra esta semana y una clase tomada.
    await reservarPara(carla, '2026-11-30', '09:30');
    await reservarPara(carla, '2026-12-01', '09:00');
    const deCarla = await reservarPara(carla, '2026-11-30', '08:30');
    await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, deCarla.bookingId));

    const rail = await loadRail(db, sofia, now, { storage: { url: (k) => k } });
    expect(rail.proxima).toMatchObject({ time: '10:00', reformer: hoy.reformerNumber, day: { title: 'Hoy, lunes 30' }, coach: { short: 'Gaby' } });
    // El lunes 7 ya no es de esta semana (hoy a 6 días).
    expect(rail.mas).toBe(2);
    expect(rail.tomadas).toBe(1);
  });
});

describe('las fichas de tu paquete', () => {
  it('con un paquete: una ficha por clase, llenas las que quedan', () => {
    expect(saldoFichas({ kind: 'clases', quedan: 5, de: 8, vence: '2026-12-30' })).toEqual({ total: 8, llenas: 5, mas: 0 });
  });

  it('con varios paquetes: tantas como clases quedan, todas llenas', () => {
    expect(saldoFichas({ kind: 'clases', quedan: 7, de: null, vence: '2026-12-30' })).toEqual({ total: 7, llenas: 7, mas: 0 });
  });

  it('se dibujan 16 como mucho y el resto va en «+N»', () => {
    expect(saldoFichas({ kind: 'clases', quedan: 20, de: 20, vence: '2026-12-30' })).toEqual({ total: 16, llenas: 16, mas: 4 });
    expect(saldoFichas({ kind: 'clases', quedan: 18, de: null, vence: '2026-12-30' })).toEqual({ total: 16, llenas: 16, mas: 2 });
  });

  it('si le quedan más que las de su paquete, no hay más llenas que fichas', () => {
    expect(saldoFichas({ kind: 'clases', quedan: 10, de: 8, vence: '2026-12-30' })).toEqual({ total: 10, llenas: 10, mas: 0 });
    expect(saldoFichas({ kind: 'clases', quedan: 3, de: 0, vence: '2026-12-30' })).toEqual({ total: 3, llenas: 3, mas: 0 });
  });

  it('Ilimitado, sin paquete y paquete terminado no llevan fichas', () => {
    expect(saldoFichas({ kind: 'ilimitado', vence: '2026-12-30' })).toBeNull();
    expect(saldoFichas({ kind: 'nunca' })).toBeNull();
    expect(saldoFichas({ kind: 'terminado' })).toBeNull();
  });
});
