import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer, waitlistEntry } from '@/db/schema';
import { turnoPasado } from '@/components/alumna/horario/day-list';
import { classState, dayParts, loadHorario, rangeLabel, stateLabel, weekTitle, type ClassView } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const storage = { url: (key: string) => `/fotos/${key}` };

describe('los nombres de los días', () => {
  it('hoy y los demás', () => {
    expect(dayParts('2026-11-30', '2026-11-30')).toEqual({
      date: '2026-11-30',
      tag: 'HOY',
      day: 30,
      title: 'Hoy, lunes 30',
      short: 'Hoy 30',
      eyebrow: 'Hoy · lunes 30',
      long: 'Lunes 30 de noviembre',
      month: 'Noviembre 2026',
    });
    expect(dayParts('2026-12-02', '2026-11-30')).toMatchObject({ tag: 'MIÉ', title: 'Miércoles 2', short: 'Mié 2', eyebrow: 'Miércoles 2', long: 'Miércoles 2 de diciembre', month: 'Diciembre 2026' });
    expect(dayParts('2026-12-05', '2026-11-30')).toMatchObject({ tag: 'SÁB', short: 'Sáb 5' });
  });

  it('las fechas de la semana', () => {
    expect(rangeLabel('2026-11-30', '2026-12-05')).toBe('30 nov – 5 dic');
    expect(rangeLabel('2026-12-07', '2026-12-12')).toBe('7 – 12 dic');
    expect(weekTitle('2026-11-30', '2026-12-05')).toEqual({ eyebrow: 'Noviembre y diciembre', title: 'Semana del 30 al 5' });
    expect(weekTitle('2026-12-07', '2026-12-12')).toEqual({ eyebrow: 'Diciembre', title: 'Semana del 7 al 12' });
  });
});

describe('el estado de una clase', () => {
  const now = at('2026-11-30', '07:12');
  const rules = DEFAULT_BOOKING_RULES;
  const c = (time: string, free: number, mine: number | null = null) => ({ startsAt: at('2026-11-30', time), free, mine });

  it.each([
    [c('06:00', 5), 'paso'],
    [c('06:00', 5, 3), 'paso'],
    [c('10:00', 4, 3), 'mia'],
    [c('10:00', 0), 'llena'],
    [c('10:00', 1), 'ultimo'],
    [c('10:00', 3), 'libre'],
  ] as const)('%j es %s', (clase, state) => {
    expect(classState(clase, now, rules)).toBe(state);
  });

  it('si el estudio cierra la reserva antes de empezar, «Reservas cerradas»', () => {
    expect(classState(c('07:30', 3), now, { ...rules, cierraMinutos: 30 })).toBe('cerrada');
  });

  it.each([
    [{ state: 'libre', free: 3, myReformer: null }, '3 lugares'],
    [{ state: 'ultimo', free: 1, myReformer: null }, 'Último lugar'],
    [{ state: 'llena', free: 0, myReformer: null }, 'Llena'],
    [{ state: 'mia', free: 4, myReformer: 3 }, 'Tu lugar · 3'],
    [{ state: 'paso', free: 5, myReformer: null }, 'Ya pasó'],
    [{ state: 'cerrada', free: 3, myReformer: null }, 'Reservas cerradas'],
  ] as const)('%j dice «%s»', (clase, text) => {
    expect(stateLabel(clase)).toBe(text);
  });

  it('un turno ya pasó solo si pasaron todas sus clases', () => {
    const c = (state: ClassView['state']) => ({ state }) as ClassView;
    expect(turnoPasado([c('paso'), c('paso')])).toBe(true);
    expect(turnoPasado([c('paso'), c('libre')])).toBe(false);
    expect(turnoPasado([])).toBe(false);
  });
});

describe('el horario de la semana', () => {
  const NOW = at('2026-11-30', '07:12');
  let db: Db;
  let studio: Studio;
  let sofia: string;
  const ids: Record<string, string> = {};

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    for (const [key, date, time] of [
      ['6', '2026-11-30', '06:00'],
      ['8', '2026-11-30', '08:00'],
      ['9', '2026-11-30', '09:00'],
      ['10', '2026-11-30', '10:00'],
      ['18', '2026-11-30', '18:00'],
      ['manana', '2026-12-01', '08:00'],
      ['cancelada', '2026-12-02', '08:00'],
      ['domingo', '2026-12-06', '09:00'],
      // Hoy + 7 ya se puede reservar (regla 3 del 2a), así que sale; hoy + 8 todavía no.
      ['lunes7', '2026-12-07', '08:00'],
      ['fuera', '2026-12-08', '08:00'],
    ]) {
      ids[key] = await makeClass(db, studio, date, time);
    }
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, ids.cancelada));
    // A las 9:00 quedan 4 reservas: un lugar.
    for (let i = 0; i < 4; i++) {
      const id = await makeStudent(db, `Alumna ${i}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      await book(db, alumna(id), { studentId: id, classId: ids['9'] }, NOW);
    }
    await book(db, alumna(sofia), { studentId: sofia, classId: ids['10'] }, NOW);
    await fillClass(db, ids.manana, NOW);
    // Una oferta en pie aparta su reformer; una vencida no.
    const otra = await makeStudent(db, 'Mariana');
    const offer = (classId: string, reformerId: string, minutes: number) => ({
      id: randomUUID(),
      classId,
      studentId: otra,
      status: 'ofrecida',
      reformerId,
      offeredAt: NOW,
      offerExpiresAt: new Date(NOW.getTime() + minutes * 60_000),
    });
    await db.insert(waitlistEntry).values([offer(ids['18'], studio.reformers[4].id, 20), offer(ids['8'], studio.reformers[4].id, -5)]);
  });

  it('de hoy a hoy + 7 (lo que ya se puede reservar), sin días vacíos ni clases canceladas', async () => {
    const h = await loadHorario(db, sofia, NOW, { storage });
    expect(h.today).toBe('2026-11-30');
    expect(h.days.map((d) => d.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-06', '2026-12-07']);
    expect(h.range).toBe('30 nov – 7 dic');
    expect(h).toMatchObject({ hasta: '2026-12-07', abreDias: 7 });
    expect(h.week).toEqual({ eyebrow: 'Noviembre y diciembre', title: 'Semana del 30 al 7' });
    expect(h.days[0]).toMatchObject({ tag: 'HOY', title: 'Hoy, lunes 30', mine: true });
    expect(h.days[1]).toMatchObject({ tag: 'MAR', mine: false });
  });

  it('cada clase con sus lugares y su estado', async () => {
    const h = await loadHorario(db, sofia, NOW, { storage });
    expect(h.days[0].classes.map((c) => [c.time, c.turno, c.free, c.state, c.myReformer])).toEqual([
      ['06:00', 'manana', 5, 'paso', null],
      ['08:00', 'manana', 5, 'libre', null],
      ['09:00', 'manana', 1, 'ultimo', null],
      ['10:00', 'manana', 4, 'mia', 3],
      ['18:00', 'tarde', 4, 'libre', null],
    ]);
    expect(h.days[0].classes.map((c) => c.label)).toEqual(['Ya pasó', '5 lugares', 'Último lugar', 'Tu lugar · 3', '4 lugares']);
    expect(h.days[1].classes[0]).toMatchObject({ free: 0, state: 'llena', label: 'Llena' });
  });

  it('un reformer fuera de uso no es lugar, aunque una oferta lo aparte', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, studio.reformers[4].id));
    const h = await loadHorario(db, sofia, NOW, { storage });
    // A las 18:00 la oferta aparta el 5, que ya no está en uso: quedan libres los otros 4.
    expect(h.days[0].classes.find((c) => c.time === '18:00')!.free).toBe(4);
    expect(h.days[0].classes.find((c) => c.time === '08:00')!.free).toBe(4);
  });

  it('las coaches, con su nombre corto y su foto si la tienen', async () => {
    const h = await loadHorario(db, sofia, NOW, { storage });
    expect(h.coaches).toEqual([{ id: studio.coachId, name: 'Gaby', short: 'Gaby', first: 'Gaby', photo: null }]);
    expect(h.days[0].classes[0].coachId).toBe(studio.coachId);
  });

  it('sin cuenta, ninguna clase es suya', async () => {
    const h = await loadHorario(db, null, NOW, { storage });
    expect(h.days[0].classes[3]).toMatchObject({ time: '10:00', state: 'libre', free: 4, myReformer: null });
    expect(h.days[0].mine).toBe(false);
  });

  it('a las 23:30 de Cancún (en UTC ya es mañana), hoy sigue siendo el día de Cancún', async () => {
    const tarde = await createTestDb();
    const s = await makeStudio(tarde);
    const now = at('2026-11-30', '23:30');
    expect(now.toISOString().slice(0, 10)).toBe('2026-12-01');
    const hoy = await makeClass(tarde, s, '2026-11-30', '20:00');
    const manana = await makeClass(tarde, s, '2026-12-01', '20:00');
    const h = await loadHorario(tarde, null, now, { storage });
    expect(h.today).toBe('2026-11-30');
    expect(h.days.map((d) => [d.date, d.title])).toEqual([
      ['2026-11-30', 'Hoy, lunes 30'],
      ['2026-12-01', 'Martes 1'],
    ]);
    expect(h.days[0].classes.map((c) => [c.id, c.date, c.time, c.turno, c.state])).toEqual([[hoy, '2026-11-30', '20:00', 'tarde', 'paso']]);
    expect(h.days[1].classes.map((c) => [c.id, c.date, c.time, c.turno, c.state])).toEqual([[manana, '2026-12-01', '20:00', 'tarde', 'libre']]);
  });

  it('sin clases, sin días', async () => {
    const vacia = await createTestDb();
    const h = await loadHorario(vacia, null, NOW, { storage });
    expect(h.days).toEqual([]);
    expect(h.range).toBe('');
  });
});
