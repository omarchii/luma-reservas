import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, reformer, setting, teamMember } from '@/db/schema';
import { favoritos, loadCamino, loadTomadas, mesAMes, metasDe, type Tomada } from '@/lib/alumna/camino';
import { pendingGoal } from '@/lib/alumna/metas';
import { book } from '@/lib/booking/book';
import { notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/** Lunes 30 de noviembre. */
const NOW = at('2026-11-30', '07:00');

const t = (o: Partial<Tomada>): Tomada => ({ bookingId: 'b', date: '2026-11-03', time: '19:00', coachId: 'gaby', coachName: 'Gaby', reformer: 3, reformerLabel: 'al centro del salón', ...o });

describe('las metas', () => {
  it('cuáles lleva, cuál sigue y cuánto le falta', () => {
    expect(metasDe(0, [1, 10, 25])).toEqual({
      metas: [
        { n: 1, lograda: false, faltan: 1, clase: null },
        { n: 10, lograda: false, faltan: 10, clase: null },
        { n: 25, lograda: false, faltan: 25, clase: null },
      ],
      siguiente: 1,
      faltan: 1,
    });
    expect(metasDe(10, [1, 10, 25])).toMatchObject({ siguiente: 25, faltan: 15 });
    expect(metasDe(10, [1, 10, 25]).metas.map((m) => m.lograda)).toEqual([true, true, false]);
    expect(metasDe(30, [1, 10, 25])).toMatchObject({ siguiente: null, faltan: 0 });
  });

  it('cada meta lograda trae la clase con la que llegó (H11)', () => {
    // Como las da `loadTomadas`: de la más nueva a la más vieja.
    const t = (date: string, coachName: string): Tomada => ({ bookingId: date, date, time: '18:00', coachId: `c-${coachName}`, coachName, reformer: 1, reformerLabel: '' });
    const lista = [t('2026-11-25', 'Ross'), t('2026-11-20', 'José'), t('2026-11-10', 'Cami')];
    const { metas } = metasDe(3, [1, 2, 10], lista);
    expect(metas.map((m) => m.clase)).toEqual([
      { date: '2026-11-10', coachId: 'c-Cami', coachName: 'Cami' },
      { date: '2026-11-20', coachId: 'c-José', coachName: 'José' },
      null,
    ]);
    // Sin la lista (como el saldo del menú), sin clase.
    expect(metasDe(3, [1, 2, 10]).metas[0].clase).toBeNull();
  });
});

describe('sus favoritos', () => {
  it('el que más se repite; si empatan, el más reciente (la lista va de la más nueva a la más vieja)', () => {
    const lista = [
      t({ date: '2026-11-21', time: '09:00', coachId: 'andrea', coachName: 'Andrea', reformer: 2 }),
      t({ date: '2026-11-12' }),
      t({ date: '2026-11-10', coachId: 'andrea', coachName: 'Andrea', reformer: 2, time: '09:00' }),
      t({ date: '2026-11-03' }),
    ];
    const f = favoritos(lista);
    // Empate 2 a 2: gana Andrea, que fue la última.
    expect(f.coach).toEqual({ id: 'andrea', name: 'Andrea', veces: 2, otras: [{ id: 'gaby', name: 'Gaby', veces: 2 }] });
    expect(f.reformer).toEqual({ number: 2, label: 'al centro del salón', veces: 2 });
  });

  it('su horario: la hora que más se repite y los días con al menos un tercio de esas clases, hasta dos', () => {
    const lista = [
      t({ date: '2026-11-26' }), // jueves
      t({ date: '2026-11-24' }), // martes
      t({ date: '2026-11-19' }), // jueves
      t({ date: '2026-11-17' }), // martes
      t({ date: '2026-11-14', time: '09:00' }), // sábado
    ];
    expect(favoritos(lista).horario).toEqual({ time: '19:00', dias: [1, 3], veces: 4 });
    // Repartidas en muchos días: solo la hora.
    const sueltas = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28'].map((date) => t({ date }));
    expect(favoritos(sueltas).horario).toEqual({ time: '19:00', dias: [], veces: 6 });
  });

  it('sin clases, no hay favoritos', () => {
    expect(favoritos([])).toEqual({ coach: null, reformer: null, horario: null });
  });
});

describe('mes a mes', () => {
  it('del mes de la primera al de hoy, con los meses en cero', () => {
    expect(mesAMes([t({ date: '2026-11-21' }), t({ date: '2026-11-03' }), t({ date: '2026-09-10' })], '2026-11-30')).toEqual([
      { month: '2026-09', n: 1 },
      { month: '2026-10', n: 0 },
      { month: '2026-11', n: 2 },
    ]);
    expect(mesAMes([t({ date: '2025-12-31' })], '2026-01-05')).toEqual([
      { month: '2025-12', n: 1 },
      { month: '2026-01', n: 0 },
    ]);
    expect(mesAMes([], '2026-11-30')).toEqual([]);
  });
});

describe('Tu camino, de la base', () => {
  let db: Db;
  let studio: Studio;
  let sofia: string;
  let pkg: string;
  let andrea: string;

  /** Una clase ya pasada con su reserva en ese estado (por omisión, tomada). Devuelve la clase. */
  const pasada = async (who: string, date: string, time: string, n: number, o: { coachId?: string; status?: string } = {}) => {
    const classId = await makeClass(db, { ...studio, coachId: o.coachId ?? studio.coachId }, date, time);
    await db.insert(booking).values({ studentId: who, classId, reformerId: studio.reformers[n - 1].id, packageId: pkg, status: o.status ?? 'tomada' });
    return classId;
  };

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    [{ id: andrea }] = await db.insert(teamMember).values({ name: 'Andrea', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await db.update(reformer).set({ label: 'al centro del salón' }).where(eq(reformer.id, studio.reformers[2].id));
  });

  it('sin clases tomadas', async () => {
    expect(await loadCamino(db, sofia, NOW)).toMatchObject({
      tomadas: 0,
      desde: null,
      siguiente: 1,
      faltan: 1,
      reservadasSemana: 0,
      coach: null,
      reformer: null,
      horario: null,
      meses: [],
      ultima: null,
      lista: [],
    });
  });

  it('solo cuentan sus tomadas, con todo el tablero', async () => {
    await pasada(sofia, '2026-09-15', '19:00', 3); // martes
    await pasada(sofia, '2026-11-03', '19:00', 3); // martes
    const delDiez = await pasada(sofia, '2026-11-10', '19:00', 3); // martes
    await pasada(sofia, '2026-11-12', '19:00', 3); // jueves
    await pasada(sofia, '2026-11-21', '09:00', 2, { coachId: andrea }); // sábado
    // No cuentan: una falta, una cancelada tarde y la de otra alumna.
    await pasada(sofia, '2026-11-17', '19:00', 3, { status: 'falta' });
    await pasada(sofia, '2026-11-19', '19:00', 3, { status: 'cancelada_tarde' });
    const mariana = await makeStudent(db, 'Mariana');
    await db.insert(booking).values({ studentId: mariana, classId: delDiez, reformerId: studio.reformers[3].id, packageId: pkg, status: 'tomada' });
    // Reservadas: una esta semana (de hoy a 6 días) y otra la que sigue.
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-12-02', '19:00') }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-12-07', '19:00') }, NOW);

    const c = await loadCamino(db, sofia, NOW);
    expect(c).toMatchObject({
      tomadas: 5,
      desde: '2026-09-15',
      siguiente: 10,
      faltan: 5,
      reservadasSemana: 1,
      coach: { id: studio.coachId, name: 'Gaby', veces: 4, otras: [{ id: andrea, name: 'Andrea', veces: 1 }] },
      reformer: { number: 3, label: 'al centro del salón', veces: 4 },
      // A las 7 PM: 3 martes y 1 jueves; el jueves no llega a un tercio.
      horario: { time: '19:00', dias: [1], veces: 4 },
      meses: [
        { month: '2026-09', n: 1 },
        { month: '2026-10', n: 0 },
        { month: '2026-11', n: 4 },
      ],
      ultima: { date: '2026-11-21', time: '09:00', coachName: 'Andrea', reformer: 2 },
    });
    expect(c.metas.filter((m) => m.lograda).map((m) => m.n)).toEqual([1]);
    expect(c.lista.map((x) => x.date)).toEqual(['2026-11-21', '2026-11-12', '2026-11-10', '2026-11-03', '2026-09-15']);
  });

  it('dos tomadas a la misma hora salen siempre en el mismo orden (por la reserva)', async () => {
    // Un solo salón: dos clases en pie no pueden empezar a la misma hora, así que la segunda se canceló después de tomarla.
    const una = await makeClass(db, studio, '2026-11-10', '19:00');
    const [{ id: otra }] = await db
      .insert(classSession)
      .values({ localDate: '2026-11-10', startsAt: at('2026-11-10', '19:00'), durationMinutes: 50, coachId: studio.coachId, status: 'cancelada' })
      .returning({ id: classSession.id });
    const b1 = '00000000-0000-4000-8000-000000000001';
    const b2 = '00000000-0000-4000-8000-000000000002';
    await db.insert(booking).values({ id: b1, studentId: sofia, classId: una, reformerId: studio.reformers[0].id, packageId: pkg, status: 'tomada' });
    await db.insert(booking).values({ id: b2, studentId: sofia, classId: otra, reformerId: studio.reformers[1].id, packageId: pkg, status: 'tomada' });
    expect((await loadTomadas(db, sofia)).map((x) => x.bookingId)).toEqual([b2, b1]);
    expect((await loadTomadas(db, sofia)).map((x) => x.bookingId)).toEqual([b2, b1]);
  });

  it('la clase de cada meta es la misma en Tu camino y en la meta lograda, también si dos empatan en la hora (H11, H12)', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, metas: [1, 2, 3, 4] } });
    await pasada(sofia, '2026-11-03', '19:00', 1);
    // El empate: dos tomadas que empiezan a la misma hora, cada una con su coach (como arriba, la segunda clase se canceló después).
    const una = await makeClass(db, studio, '2026-11-10', '19:00');
    const [{ id: otra }] = await db
      .insert(classSession)
      .values({ localDate: '2026-11-10', startsAt: at('2026-11-10', '19:00'), durationMinutes: 50, coachId: andrea, status: 'cancelada' })
      .returning({ id: classSession.id });
    // La reserva más nueva primero, para que el orden en que se guardan no decida por ellas.
    await db.insert(booking).values({ id: '00000000-0000-4000-8000-000000000002', studentId: sofia, classId: otra, reformerId: studio.reformers[1].id, packageId: pkg, status: 'tomada' });
    await db.insert(booking).values({ id: '00000000-0000-4000-8000-000000000001', studentId: sofia, classId: una, reformerId: studio.reformers[0].id, packageId: pkg, status: 'tomada' });
    await pasada(sofia, '2026-11-12', '19:00', 1);

    const { metas } = await loadCamino(db, sofia, NOW);
    // Por la reserva: la 2 es la de Gaby y la 3 la de Andrea.
    expect(metas.map((m) => m.clase?.coachName)).toEqual(['Gaby', 'Gaby', 'Andrea', 'Gaby']);
    for (const m of metas) {
      await notifyStudent(db, sofia, notices.meta(m.n, m.n + 1));
      expect((await pendingGoal(db, sofia))?.clase).toEqual(m.clase);
    }
  });
});
