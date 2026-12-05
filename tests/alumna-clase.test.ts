import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer, setting, waitlistEntry } from '@/db/schema';
import { creditFor, loadClase, notaClase } from '@/lib/alumna/clase';
import { saldoResumen } from '@/lib/alumna/saldo';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import type { PackageView } from '@/lib/booking/decide';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 3, pauses: [], followsId: null, validityDays: 44, ...o });
const rules = { ilimitadoPorDia: 1 };
const HOY = '2026-11-30';

describe('si tiene clase para esa fecha', () => {
  it('con clases: qué usa', () => {
    expect(creditFor([pkg({})], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Usa 1 de tus 3 clases' });
    expect(creditFor([pkg({ balance: 1 })], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Usa tu última clase' });
    expect(creditFor([pkg({ classes: null, balance: 0 })], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Va con tu Ilimitado' });
  });

  it('con dos paquetes, cuenta todas sus clases, como el saldo', () => {
    // Renovó antes de acabar el viejo: usa el que vence primero (1 clase), pero le quedan 9.
    const dos = [pkg({ balance: 1, expiresOn: '2026-12-10' }), pkg({ id: 'p2', balance: 8, expiresOn: '2026-12-30' })];
    expect(creditFor(dos, '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Usa 1 de tus 9 clases' });
    expect(saldoResumen(dos, HOY)).toMatchObject({ kind: 'clases', quedan: 9 });
    // Uno vencido no suma, igual que en el saldo.
    expect(creditFor([pkg({ balance: 1 }), pkg({ id: 'p2', balance: 4, expiresOn: '2026-11-20' })], '2026-12-02', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Usa tu última clase' });
  });

  it('con Ilimitado de más de una por día, lo dice con su número', () => {
    const ilimitado = [pkg({ classes: null, balance: 0 })];
    expect(creditFor(ilimitado, '2026-12-02', { p1: 2 }, { ilimitadoPorDia: 2 }, HOY)).toMatchObject({ kind: 'sin', reason: 'ilimitado_dia', text: 'Con tu Ilimitado son 2 clases por día.', paquetes: false });
    expect(creditFor(ilimitado, '2026-12-02', { p1: 1 }, { ilimitadoPorDia: 2 }, HOY)).toEqual({ kind: 'ok', line: 'Va con tu Ilimitado' });
  });

  const VER = { label: 'Ver paquetes', href: '/paquetes' };
  it.each([
    ['nunca ha tenido', [], {}, [], 'nunca', 'Todavía no tienes clases.', true, 'Todavía no tienes paquete. Elige uno y aparta este lugar.', VER],
    ['se le acabaron', [pkg({ balance: 0 })], {}, [], 'terminado', 'Ya no te quedan clases.', true, 'Ya usaste todas tus clases. Con otro paquete apartas este lugar.', VER],
    ['su paquete venció con clases', [pkg({ expiresOn: '2026-11-20' })], {}, [], 'terminado', 'Ya no te quedan clases.', true, 'Tu paquete venció el viernes 20. Con otro paquete apartas este lugar.', VER],
    ['vence antes de la clase', [pkg({ expiresOn: '2026-12-01' })], {}, [], 'vence_antes', 'Tu paquete vence antes de esta clase.', true, 'Tu paquete vence el martes 1, antes de esta clase.', VER],
    ['empieza después de la clase', [pkg({ startsOn: '2026-12-05' })], {}, [], 'empieza_despues', 'Tu paquete empieza después de esta clase.', true, 'Tu paquete empieza el sábado 5, después de esta clase.', VER],
    ['ese día está en pausa', [pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-05' }] })], {}, [], 'pausa', 'Ese día tu paquete está en pausa.', false, 'Tu paquete está en pausa y sigue el domingo 6. Quítala y reservas.', { label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa&paquete=p1' }],
    ['su Ilimitado ya tiene clase ese día', [pkg({ classes: null, balance: 0 })], { p1: 1 }, ['08:00'], 'ilimitado_dia', 'Con tu Ilimitado es una clase por día.', false, 'Con tu Ilimitado va una clase por día, y el miércoles 2 ya tienes la de las 8:00 AM.', { label: 'Ver mi reserva', href: '/mis-clases' }],
  ] as const)('%s', (_, pkgs, used, mismoDia, reason, text, paquetes, frase, accion) => {
    expect(creditFor([...pkgs], '2026-12-02', used, rules, HOY, { mismoDia: [...mismoDia] })).toEqual({ kind: 'sin', reason, text, paquetes, frase, accion });
  });

  it('el Ilimitado de dos por día, hoy', () => {
    const c = creditFor([pkg({ classes: null, balance: 0 })], HOY, { p1: 2 }, { ilimitadoPorDia: 2 }, HOY, { mismoDia: ['08:00', '09:00'] });
    expect(c).toMatchObject({ frase: 'Con tu Ilimitado van 2 clases por día, y hoy ya tienes las de 8:00 y 9:00 AM.' });
    expect(creditFor([pkg({ classes: null, balance: 0 })], HOY, { p1: 2 }, { ilimitadoPorDia: 2 }, HOY, { mismoDia: ['09:00', '18:00'] })).toMatchObject({ frase: 'Con tu Ilimitado van 2 clases por día, y hoy ya tienes las de 9:00 AM y 6:00 PM.' });
  });

  it('el Ilimitado con la del día cancelada tarde: «usaste», y sin reserva que ver', () => {
    const ili = [pkg({ classes: null, balance: 0 })];
    expect(creditFor(ili, HOY, { p1: 1 }, rules, HOY, { canceladasTarde: ['08:00'] })).toMatchObject({
      frase: 'Con tu Ilimitado va una clase por día, y hoy ya usaste la de las 8:00 AM.',
      accion: { label: 'Ver mis clases', href: '/mis-clases' },
    });
    expect(creditFor(ili, HOY, { p1: 2 }, { ilimitadoPorDia: 2 }, HOY, { mismoDia: ['08:00'], canceladasTarde: ['09:00'] })).toMatchObject({
      frase: 'Con tu Ilimitado van 2 clases por día, y hoy ya tienes la de las 8:00 AM y usaste la de las 9:00 AM.',
      accion: { label: 'Ver mi reserva', href: '/mis-clases' },
    });
  });

  it('con dos paquetes en pausa ese día, sigue el día después de la que termina primero', () => {
    const dos = [pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-09' }] }), pkg({ id: 'p2', pauses: [{ from: '2026-12-02', to: '2026-12-05' }] })];
    expect(creditFor(dos, '2026-12-02', {}, rules, HOY)).toMatchObject({ reason: 'pausa', frase: 'Tu paquete está en pausa y sigue el domingo 6. Quítala y reservas.' });
  });

  // Duda 2 (decidido por el usuario el 2026-12-04): el paquete nuevo espera en fila al que está en pausa (regla 1) y no
  // empieza hasta que este vence. Lo que le impide reservar ese día es la pausa: se dice la pausa, no «empieza después».
  it('en pausa con otro en fila que todavía no empieza: la frase de la pausa, con clases o con un Ilimitado detrás', () => {
    const enPausa = pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-05' }] });
    const fila = { startsOn: '2026-12-16', expiresOn: '2027-01-15', followsId: 'p1' };
    const sin = { kind: 'sin', reason: 'pausa', text: 'Ese día tu paquete está en pausa.', paquetes: false, frase: 'Tu paquete está en pausa y sigue el domingo 6. Quítala y reservas.', accion: { label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa&paquete=p1' } };
    expect(creditFor([enPausa, pkg({ id: 'p2', balance: 12, ...fila })], '2026-12-02', {}, rules, HOY)).toEqual(sin);
    expect(creditFor([enPausa, pkg({ id: 'p2', classes: null, balance: 0, ...fila })], '2026-12-02', {}, rules, HOY)).toEqual(sin);
    // Pasada la pausa, reserva con el pausado.
    expect(creditFor([enPausa, pkg({ id: 'p2', balance: 12, ...fila })], '2026-12-06', {}, rules, HOY)).toEqual({ kind: 'ok', line: 'Usa 1 de tus 15 clases' });
    // Con otro que ya empezó y le queda clase, ese día reserva con ese.
    expect(creditFor([enPausa, pkg({ id: 'p2', balance: 2, startsOn: '2026-11-20', expiresOn: '2026-12-20' })], '2026-12-02', {}, rules, HOY)).toMatchObject({ kind: 'ok' });
    // Con otro que ya empezó pero sin clases, también es la pausa.
    expect(creditFor([enPausa, pkg({ id: 'p2', balance: 0, startsOn: '2026-11-20', expiresOn: '2026-12-20' })], '2026-12-02', {}, rules, HOY)).toEqual(sin);
  });

  it('la nota sale de las reglas, en singular y sin ceros', () => {
    expect(notaClase({ llegaMinutosAntes: 10, cancelarHoras: 6 })).toBe('Llega 10 minutos antes. Cancela sin costo hasta 6 horas antes.');
    expect(notaClase({ llegaMinutosAntes: 1, cancelarHoras: 1 })).toBe('Llega 1 minuto antes. Cancela sin costo hasta 1 hora antes.');
    expect(notaClase({ llegaMinutosAntes: 0, cancelarHoras: 0 })).toBe('Llega puntual. Cancela sin costo hasta que empiece.');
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
      notaLineas: ['Llega 10 minutos antes.', 'Cancela sin costo hasta 6 horas antes.'],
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
    expect(c).toMatchObject({ closed: 'Ya tienes lugar en esta clase.', razon: 'mia', mine: 4 });
  });

  it('llena, ya empezada, cerrada o cancelada: su razón', async () => {
    await fillClass(db, cls, NOW);
    expect(await loadClase(db, cls, sofia, NOW, { storage })).toMatchObject({ closed: 'Esta clase está llena.', razon: 'llena', suggestedId: null });
    expect(await loadClase(db, cls, sofia, at('2026-11-30', '10:05'), { storage })).toMatchObject({ closed: 'Esta clase ya empezó.', razon: 'empezo' });
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect(await loadClase(db, cls, sofia, NOW, { storage })).toMatchObject({ closed: 'El estudio canceló esta clase.', razon: 'quito' });
  });

  it('con las reservas cerradas antes de empezar, «cerro»', async () => {
    // Como `tests/booking-book.test.ts`: `createTestDb` no trae el renglón de las reglas, se inserta.
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    expect(await loadClase(db, cls, sofia, at('2026-11-30', '09:30'), { storage })).toMatchObject({ razon: 'cerro' });
  });

  it('una que todavía no abre, lo dice', async () => {
    // Hoy + abreDias (7): del lunes 30 al lunes 7 (lectura 1).
    const lejos = await makeClass(db, studio, '2026-12-07', '10:00');
    expect(await loadClase(db, lejos, sofia, NOW, { storage })).toMatchObject({ closed: null, razon: null, abreEl: null });
    const masLejos = await makeClass(db, studio, '2026-12-08', '10:00');
    expect(await loadClase(db, masLejos, sofia, NOW, { storage })).toMatchObject({ closed: 'Esta clase se abre 7 días antes.', razon: 'abre', abreEl: '2026-12-01' });
    // «Hoy» es el día de Cancún: a las 11:30 PM del lunes 30 (ya martes 1 en UTC), todavía no abre y abre el martes 1.
    expect(await loadClase(db, masLejos, sofia, at('2026-11-30', '23:30'), { storage })).toMatchObject({ razon: 'abre', abreEl: '2026-12-01' });
    // Y el martes 1 a primera hora (hora de Cancún) ya se puede reservar.
    expect(await loadClase(db, masLejos, sofia, at('2026-12-01', '00:05'), { storage })).toMatchObject({ closed: null, razon: null, abreEl: null });
  });

  it('una clase que no existe no es nada', async () => {
    expect(await loadClase(db, 'x', sofia, NOW, { storage })).toBeNull();
    expect(await loadClase(db, randomUUID(), sofia, NOW, { storage })).toBeNull();
  });

  it('un reformer fuera de uso no sale, y el centro se cuenta sin él', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, reformerId(5)));
    const c = await loadClase(db, cls, sofia, NOW, { storage });
    expect(c!.seats.map((s) => s.number)).toEqual([1, 2, 3, 4]);
    expect(c!.suggestedId).toBe(reformerId(2));
  });

  it('con su Ilimitado ya reservado ese día, no tiene clase para otra de ese día', async () => {
    const lia = await makeStudent(db, 'Lía');
    await grantPackage(db, SISTEMA, { studentId: lia, typeKey: 'ilimitado' }, NOW);
    expect((await loadClase(db, cls, lia, NOW, { storage }))!.credit).toEqual({ kind: 'ok', line: 'Va con tu Ilimitado' });
    const temprano = await makeClass(db, studio, '2026-11-30', '08:00');
    await book(db, alumna(lia), { studentId: lia, classId: temprano }, NOW);
    expect((await loadClase(db, cls, lia, NOW, { storage }))!.credit).toMatchObject({
      kind: 'sin',
      reason: 'ilimitado_dia',
      text: 'Con tu Ilimitado es una clase por día.',
      paquetes: false,
      frase: 'Con tu Ilimitado va una clase por día, y hoy ya tienes la de las 8:00 AM.',
      accion: { label: 'Ver mi reserva', href: '/mis-clases' },
    });
    // Otro día sí.
    const manana = await makeClass(db, studio, '2026-12-01', '08:00');
    expect((await loadClase(db, manana, lia, NOW, { storage }))!.credit.kind).toBe('ok');
  });

  it('con un paquete de clases y un Ilimitado, la frase solo cuenta la del Ilimitado', async () => {
    const lia = await makeStudent(db, 'Lía');
    // La muestra vence antes: la de las 8:00 la usa a ella (regla 1); la de las 9:00, el Ilimitado.
    const muestra = await grantPackage(db, SISTEMA, { studentId: lia, typeKey: 'muestra', startsOn: '2026-11-10' }, NOW);
    await grantPackage(db, SISTEMA, { studentId: lia, typeKey: 'ilimitado' }, NOW);
    expect((await book(db, alumna(lia), { studentId: lia, classId: await makeClass(db, studio, '2026-11-30', '08:00') }, NOW)).packageId).toBe(muestra);
    await book(db, alumna(lia), { studentId: lia, classId: await makeClass(db, studio, '2026-11-30', '09:00') }, NOW);
    expect((await loadClase(db, cls, lia, NOW, { storage }))!.credit).toMatchObject({
      reason: 'ilimitado_dia',
      frase: 'Con tu Ilimitado va una clase por día, y hoy ya tienes la de las 9:00 AM.',
      accion: { label: 'Ver mi reserva', href: '/mis-clases' },
    });
  });

  it('con el Ilimitado, la del día cancelada tarde: «ya usaste» y «Ver mis clases»', async () => {
    const lia = await makeStudent(db, 'Lía');
    await grantPackage(db, SISTEMA, { studentId: lia, typeKey: 'ilimitado' }, NOW);
    const { bookingId } = await book(db, alumna(lia), { studentId: lia, classId: await makeClass(db, studio, '2026-11-30', '08:00') }, NOW);
    // A menos de 6 horas: tarde.
    expect(await cancelBooking(db, alumna(lia), { studentId: lia, bookingId, expected: 'tarde' }, NOW)).toEqual({ kind: 'tarde' });
    expect((await loadClase(db, cls, lia, NOW, { storage }))!.credit).toMatchObject({
      reason: 'ilimitado_dia',
      frase: 'Con tu Ilimitado va una clase por día, y hoy ya usaste la de las 8:00 AM.',
      accion: { label: 'Ver mis clases', href: '/mis-clases' },
    });
  });

  it('con el Ilimitado de dos por día, una en pie y otra cancelada tarde', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ilimitadoPorDia: 2 } }).onConflictDoUpdate({ target: setting.key, set: { value: { ...DEFAULT_BOOKING_RULES, ilimitadoPorDia: 2 } } });
    const lia = await makeStudent(db, 'Lía');
    await grantPackage(db, SISTEMA, { studentId: lia, typeKey: 'ilimitado' }, NOW);
    await book(db, alumna(lia), { studentId: lia, classId: await makeClass(db, studio, '2026-11-30', '08:00') }, NOW);
    const { bookingId } = await book(db, alumna(lia), { studentId: lia, classId: await makeClass(db, studio, '2026-11-30', '09:00') }, NOW);
    await cancelBooking(db, alumna(lia), { studentId: lia, bookingId, expected: 'tarde' }, NOW);
    expect((await loadClase(db, cls, lia, NOW, { storage }))!.credit).toMatchObject({
      reason: 'ilimitado_dia',
      frase: 'Con tu Ilimitado van 2 clases por día, y hoy ya tienes la de las 8:00 AM y usaste la de las 9:00 AM.',
      accion: { label: 'Ver mi reserva', href: '/mis-clases' },
    });
  });

  it('sin paquete, lo dice', async () => {
    const nora = await makeStudent(db, 'Nora');
    expect((await loadClase(db, cls, nora, NOW, { storage }))!.credit).toMatchObject({ kind: 'sin', reason: 'nunca', text: 'Todavía no tienes clases.', paquetes: true, frase: 'Todavía no tienes paquete. Elige uno y aparta este lugar.' });
  });
});
