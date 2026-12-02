import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, waitlistEntry } from '@/db/schema';
import { creditFor, loadClase } from '@/lib/alumna/clase';
import { saldoResumen } from '@/lib/alumna/saldo';
import { book } from '@/lib/booking/book';
import type { PackageView } from '@/lib/booking/decide';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 3, pauses: [], ...o });
const rules = { ilimitadoPorDia: 1 };
const HOY = '2026-11-30';

describe('si tiene clase para esa fecha', () => {
  it('con clases: qué usa', () => {
    expect(creditFor([pkg({})], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Usa 1 de tus 3 clases' });
    expect(creditFor([pkg({ balance: 1 })], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Usa tu última clase' });
    expect(creditFor([pkg({ classes: null, balance: 0 })], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Va con tu Ilimitado' });
  });

  it.each([
    ['nunca ha tenido', [], {}, 'nunca', 'Todavía no tienes clases.', true],
    ['se le acabaron', [pkg({ balance: 0 })], {}, 'terminado', 'Ya no te quedan clases.', true],
    ['su paquete venció', [pkg({ expiresOn: '2026-11-20' })], {}, 'terminado', 'Ya no te quedan clases.', true],
    ['vence antes de la clase', [pkg({ expiresOn: '2026-12-01' })], {}, 'vence_antes', 'Tu paquete vence antes de esta clase.', true],
    ['empieza después de la clase', [pkg({ startsOn: '2026-12-05' })], {}, 'empieza_despues', 'Tu paquete empieza después de esta clase.', true],
    ['ese día está en pausa', [pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-05' }] })], {}, 'pausa', 'Ese día tu paquete está en pausa.', false],
    ['su Ilimitado ya tiene clase ese día', [pkg({ classes: null, balance: 0 })], { p1: 1 }, 'ilimitado_dia', 'Con tu Ilimitado es una clase por día.', false],
  ] as const)('%s', (_, pkgs, used, reason, text, paquetes) => {
    expect(creditFor([...pkgs], '2026-12-02', used, rules, HOY)).toEqual({ kind: 'sin', reason, text, paquetes });
  });

  // «Ya no te quedan clases.» sale justo cuando el saldo dice «Tu paquete se terminó» (tarea 4).
  it.each([
    ['sin clases', [pkg({ balance: 0 })]],
    ['vencido', [pkg({ expiresOn: '2026-11-20' })]],
    ['vence hoy', [pkg({ expiresOn: HOY })]],
    ['vence antes de la clase', [pkg({ expiresOn: '2026-12-01' })]],
    ['empieza después de la clase', [pkg({ startsOn: '2026-12-05' })]],
    ['en pausa ese día', [pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-05' }] })]],
    ['Ilimitado ya usado ese día', [pkg({ classes: null, balance: 0 })]],
    ['Ilimitado vencido y otro sin clases', [pkg({ classes: null, balance: 0, expiresOn: '2026-11-29' }), pkg({ id: 'p2', balance: 0 })]],
    ['uno sin clases y otro vigente', [pkg({ balance: 0 }), pkg({ id: 'p2', expiresOn: '2026-12-01' })]],
  ] as const)('«Ya no te quedan clases» coincide con el saldo: %s', (_, pkgs) => {
    const credit = creditFor([...pkgs], '2026-12-02', { p1: 1 }, rules, HOY);
    const terminado = credit.kind === 'sin' && credit.reason === 'terminado';
    expect(terminado).toBe(saldoResumen([...pkgs], HOY).kind === 'terminado');
  });
});

describe('los lugares de una clase', () => {
  const NOW = at('2026-11-30', '07:12');
  const storage = { url: (k: string) => k };
  let db: Db;
  let studio: Studio;
  let sofia: string;
  let cls: string;
  const reformerId = (n: number) => studio.reformers[n - 1].id;

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    cls = await makeClass(db, studio, '2026-11-30', '10:00');
  });

  const otra = async (n: number) => {
    const id = await makeStudent(db, `Otra ${n}`);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    await book(db, alumna(id), { studentId: id, classId: cls, reformerId: reformerId(n) }, NOW);
  };

  it('todo libre: el sugerido es el del centro y puede reservar', async () => {
    const c = await loadClase(db, cls, sofia, NOW, { storage });
    expect(c).toMatchObject({
      id: cls,
      date: '2026-11-30',
      time: '10:00',
      duration: 50,
      day: { short: 'Hoy 30', eyebrow: 'Hoy · lunes 30' },
      coach: { short: 'Gaby' },
      closed: null,
      mine: null,
      credit: { kind: 'ok', line: 'Usa 1 de tus 12 clases' },
      nota: 'Llega 10 minutos antes. Cancela sin costo hasta 6 horas antes.',
    });
    expect(c!.seats.map((s) => [s.number, s.free])).toEqual([
      [1, true],
      [2, true],
      [3, true],
      [4, true],
      [5, true],
    ]);
    expect(c!.suggestedId).toBe(reformerId(3));
  });

  it('un reformer tomado no está libre, y el sugerido es el libre más cercano al centro', async () => {
    await otra(3);
    const c = await loadClase(db, cls, sofia, NOW, { storage });
    expect(c!.seats.find((s) => s.number === 3)!.free).toBe(false);
    expect(c!.suggestedId).toBe(reformerId(2));
  });

  it('una oferta en pie aparta su reformer; una vencida no', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    const offer = (reformer: number, minutes: number) => ({ id: randomUUID(), classId: cls, studentId: mariana, status: 'ofrecida', reformerId: reformerId(reformer), offeredAt: NOW, offerExpiresAt: new Date(NOW.getTime() + minutes * 60_000) });
    await db.insert(waitlistEntry).values([offer(5, 20)]);
    await db.insert(waitlistEntry).values([{ ...offer(1, -5), studentId: await makeStudent(db, 'Ana') }]);
    const c = await loadClase(db, cls, sofia, NOW, { storage });
    expect(c!.seats.map((s) => s.free)).toEqual([true, true, true, true, false]);
  });

  it('si ya tiene lugar, lo dice', async () => {
    await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: reformerId(4) }, NOW);
    const c = await loadClase(db, cls, sofia, NOW, { storage });
    expect(c).toMatchObject({ closed: 'Ya tienes lugar en esta clase.', mine: 4 });
  });

  it('llena, ya empezada o cancelada, no se puede', async () => {
    await fillClass(db, cls, NOW);
    const llena = await loadClase(db, cls, sofia, NOW, { storage });
    expect(llena).toMatchObject({ closed: 'Esta clase está llena.', suggestedId: null });
    expect((await loadClase(db, cls, sofia, at('2026-11-30', '10:05'), { storage }))!.closed).toBe('Esta clase ya empezó.');
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect((await loadClase(db, cls, sofia, NOW, { storage }))!.closed).toBe('El estudio canceló esta clase.');
  });

  it('una que todavía no abre, lo dice', async () => {
    // Hoy + abreDias (7): del lunes 30 al lunes 7 (lectura 1).
    const lejos = await makeClass(db, studio, '2026-12-07', '10:00');
    expect((await loadClase(db, lejos, sofia, NOW, { storage }))!.closed).toBeNull();
    const masLejos = await makeClass(db, studio, '2026-12-08', '10:00');
    expect((await loadClase(db, masLejos, sofia, NOW, { storage }))!.closed).toBe('Esta clase se abre 7 días antes.');
  });

  it('una clase que no existe no es nada', async () => {
    expect(await loadClase(db, 'x', sofia, NOW, { storage })).toBeNull();
    expect(await loadClase(db, randomUUID(), sofia, NOW, { storage })).toBeNull();
  });

  it('sin paquete, lo dice', async () => {
    const nora = await makeStudent(db, 'Nora');
    expect((await loadClase(db, cls, nora, NOW, { storage }))!.credit).toEqual({ kind: 'sin', reason: 'nunca', text: 'Todavía no tienes clases.', paquetes: true });
  });
});
