import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, setting, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import {
  claimBookingTick,
  closeFinishedClasses,
  closeWaitlists,
  dueExpiryNotices,
  dueReminders,
  expireOffers,
  generateSessions,
  generateSessionsIfDue,
  runBookingTick,
  sendExpiryNotices,
  sendReminders,
  startBookingClock,
  stopBookingClock,
} from '@/lib/booking/clock';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, type BookingRules } from '@/lib/booking/rules';
import { studioInstant } from '@/lib/booking/time';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeSlots, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
/** Lunes 23 de noviembre de 2026, 10:00 AM. */
const NOW = at('2026-11-23', '10:00');
const MIN = 60_000;
const noticesOf = async (studentId: string, kind: string) =>
  db
    .select()
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, kind)));
const setRules = (r: Partial<BookingRules>) => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ...r } });
const statusOf = async (id: string) => (await db.select({ s: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

describe('crear las clases desde el horario semanal', () => {
  beforeEach(async () => {
    await makeSlots(db, [
      { weekday: 0, startTime: '07:00', coachId: studio.coachId }, // lunes
      { weekday: 5, startTime: '18:00', coachId: studio.coachId }, // sábado
      { weekday: 2, startTime: '09:00', coachId: studio.coachId, active: false }, // miércoles, apagada
    ]);
  });

  it('crea las de hoy a hoy + abreDias + 7 (14 días con la regla de arranque), sin las horas que ya pasaron ni las apagadas', async () => {
    expect(await generateSessions(db, NOW)).toBe(4);
    const rows = await db.select().from(classSession).orderBy(classSession.startsAt);
    expect(rows.map((r) => r.localDate)).toEqual(['2026-11-28', '2026-11-30', '2026-12-05', '2026-12-07']);
    expect(rows[0].startsAt).toEqual(studioInstant('2026-11-28', '18:00'));
    expect(rows[0]).toMatchObject({ durationMinutes: 50, coachId: studio.coachId, status: 'programada' });
  });

  it('correrla otra vez no duplica, ni revive una clase cancelada', async () => {
    await generateSessions(db, NOW);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.localDate, '2026-11-28'));
    expect(await generateSessions(db, NOW)).toBe(0);
    expect(await db.select().from(classSession)).toHaveLength(4);
  });

  it('el reloj solo la corre cuando falta un día por crear', async () => {
    expect(await generateSessionsIfDue(db, NOW)).toBe(4);
    expect(await generateSessionsIfDue(db, at('2026-11-23', '23:00'))).toBe(0);
    // Al día siguiente ya entra el martes 8 de diciembre, que no tiene clases: no crea, pero sí avanza.
    expect(await generateSessionsIfDue(db, at('2026-11-24', '00:01'))).toBe(0);
    // El lunes 30 ya alcanza al lunes 14 de diciembre.
    expect(await generateSessionsIfDue(db, at('2026-11-30', '06:00'))).toBe(2);
  });

  it('salta sin error la hora que ya tiene una clase puesta a mano', async () => {
    const manual = await makeClass(db, studio, '2026-11-28', '18:00');
    expect(await generateSessions(db, NOW)).toBe(3);
    const sat = await db.select().from(classSession).where(eq(classSession.localDate, '2026-11-28'));
    expect(sat.map((r) => r.id)).toEqual([manual]);
  });
});

describe('la lista de espera con el reloj', () => {
  let cls: string;
  let entry: string;
  let next: string;
  let llena: Awaited<ReturnType<typeof fillClass>>;
  const T = at('2026-11-24', '09:00');
  beforeEach(async () => {
    cls = await makeClass(db, studio, '2026-11-25', '18:00');
    llena = await fillClass(db, cls, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    entry = (await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).entryId;
    next = (await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW)).entryId;
  });
  const cancelFirst = (when: Date, expected?: 'tarde') =>
    cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, expected }, when);

  it('vence la oferta a los 30 minutos, avisa y pasa a la siguiente', async () => {
    await cancelFirst(T);
    expect(await expireOffers(db, new Date(T.getTime() + 29 * MIN))).toBe(0);
    expect(await statusOf(entry)).toBe('ofrecida');
    expect(await expireOffers(db, new Date(T.getTime() + 30 * MIN))).toBe(1);
    expect(await statusOf(entry)).toBe('vencida');
    expect(await statusOf(next)).toBe('ofrecida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
    expect(await expireOffers(db, new Date(T.getTime() + 30 * MIN))).toBe(0);
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
  });

  it('al empezar la clase cierra la fila, sin avisar', async () => {
    await cancelFirst(T);
    expect(await closeWaitlists(db, at('2026-11-25', '17:59'))).toBe(0);
    expect(await closeWaitlists(db, at('2026-11-25', '18:00'))).toBe(2);
    expect(await statusOf(entry)).toBe('vencida');
    expect(await statusOf(next)).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(0);
    expect(await closeWaitlists(db, at('2026-11-25', '18:00'))).toBe(0);
  });

  it('una oferta que se acaba justo al empezar la clase no avisa «Se acabó el tiempo»: la fila se cierra sola', async () => {
    await setRules({ esperaDejaDeOfrecerMinutos: 10, esperaMinutosOferta: 30 });
    await cancelFirst(at('2026-11-25', '17:40'), 'tarde');
    expect(await statusOf(entry)).toBe('ofrecida');
    const start = at('2026-11-25', '18:00');
    expect(await expireOffers(db, start)).toBe(0);
    expect(await closeWaitlists(db, start)).toBe(2);
    expect(await statusOf(entry)).toBe('vencida');
    expect(await statusOf(next)).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(0);
    // El paso completo del reloj a esa hora tampoco avisa.
    expect(await runBookingTick(db, start)).toMatchObject({ ofertas: 0, filas: 0 });
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(0);
  });
});

describe('al terminar una clase', () => {
  it('las reservas en pie cuentan como tomadas y la primera es una meta', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW);
    await cancelBooking(db, alumna(mariana), { studentId: mariana, bookingId: m.bookingId }, NOW);

    expect(await closeFinishedClasses(db, at('2026-11-25', '18:49'))).toBe(0);
    expect(await closeFinishedClasses(db, at('2026-11-25', '18:50'))).toBe(1);
    const rows = await db.select().from(booking).where(eq(booking.classId, cls));
    expect(rows.find((r) => r.id === b.bookingId)?.status).toBe('tomada');
    expect(rows.find((r) => r.id === m.bookingId)?.status).toBe('cancelada');
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c.closedAt).toEqual(at('2026-11-25', '18:50'));
    const [n] = await noticesOf(sofia, 'meta');
    expect(n).toMatchObject({ title: 'Tomaste tu primera clase', body: 'Tu siguiente meta: 10 clases.', dedupeKey: 'meta:1' });
    expect(await noticesOf(mariana, 'meta')).toHaveLength(0);
    expect(await closeFinishedClasses(db, at('2026-11-25', '19:00'))).toBe(0);
  });

  it('una clase cancelada nunca se cierra: sus reservas no se vuelven tomadas', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(classSession.id, cls));
    expect(await closeFinishedClasses(db, at('2026-11-25', '19:00'))).toBe(0);
    const [row] = await db.select().from(booking).where(eq(booking.id, b.bookingId));
    expect(row.status).toBe('reservada');
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c.closedAt).toBeNull();
    expect(await noticesOf(sofia, 'meta')).toHaveLength(0);
  });

  it('a las 10 clases sale la meta de 10, una sola vez', async () => {
    // Nueve clases ya tomadas, escritas directo en la base.
    for (let i = 1; i <= 9; i++) {
      const [old] = await db
        .insert(classSession)
        .values({ localDate: `2026-11-${String(i).padStart(2, '0')}`, startsAt: studioInstant(`2026-11-${String(i).padStart(2, '0')}`, '07:00'), durationMinutes: 50, coachId: studio.coachId, closedAt: NOW })
        .returning();
      await db.insert(booking).values({ studentId: sofia, classId: old.id, reformerId: studio.reformers[2].id, packageId: pkg, status: 'tomada' });
    }
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await closeFinishedClasses(db, at('2026-11-25', '18:50'));
    const metas = await noticesOf(sofia, 'meta');
    expect(metas.map((n) => n.title)).toEqual(['Llegaste a 10 clases']);
    expect(metas[0].body).toBe('Tu siguiente meta: 25 clases.');
  });
});

describe('avisos con tiempo', () => {
  it('el recordatorio sale 3 horas antes, una sola vez', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await sendReminders(db, at('2026-11-25', '14:59'))).toBe(0);
    expect(await dueReminders(db, at('2026-11-25', '15:00'), DEFAULT_BOOKING_RULES)).toHaveLength(1);
    expect(await sendReminders(db, at('2026-11-25', '15:00'))).toBe(1);
    // Ya enviado: el siguiente paso ni siquiera lo vuelve a leer.
    expect(await dueReminders(db, at('2026-11-25', '15:01'), DEFAULT_BOOKING_RULES)).toHaveLength(0);
    expect(await sendReminders(db, at('2026-11-25', '15:01'))).toBe(0);
    const [n] = await noticesOf(sofia, 'recordatorio');
    expect(n).toMatchObject({ title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3' });
  });

  it('con un recordatorio de más horas, dice «mañana» o el día', async () => {
    await setRules({ recordatorioHoras: 48 });
    const manana = await makeClass(db, studio, '2026-11-26', '07:00');
    const pasado = await makeClass(db, studio, '2026-11-27', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: manana }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: pasado }, NOW);
    // Miércoles 25, 8:00 AM: la del jueves 26 es mañana y la del viernes 27 cae dentro de las 48 horas.
    expect(await sendReminders(db, at('2026-11-25', '08:00'))).toBe(2);
    const titles = (await noticesOf(sofia, 'recordatorio')).map((n) => n.title).sort();
    expect(titles).toEqual(['Tu clase es el 27 nov', 'Tu clase es mañana']);
  });

  it('el título del recordatorio compara el día de la clase con el de hoy, en Cancún', () => {
    const c = { when: 'Mié 25 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' };
    expect(notices.recordatorio('b', c, 3, '2026-11-25', '2026-11-25').title).toBe('Tu clase es hoy');
    expect(notices.recordatorio('b', c, 3, '2026-11-25', '2026-11-24').title).toBe('Tu clase es mañana');
    expect(notices.recordatorio('b', c, 3, '2026-11-25', '2026-11-23').title).toBe('Tu clase es el 25 nov');
    expect(notices.recordatorio('b', c, 3, '2026-12-01', '2026-11-30').title).toBe('Tu clase es mañana');
  });

  it('no sale si reservó con menos de 3 horas, ni si canceló', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '15:30'));
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW);
    await cancelBooking(db, alumna(mariana), { studentId: mariana, bookingId: m.bookingId }, NOW);
    expect(await sendReminders(db, at('2026-11-25', '16:00'))).toBe(0);
  });

  it('«tu paquete vence» sale 5 días antes, si le quedan clases', async () => {
    // El paquete de Sofía vence el 23 de diciembre.
    expect(await sendExpiryNotices(db, at('2026-12-17', '09:00'))).toBe(0);
    expect(await sendExpiryNotices(db, at('2026-12-18', '09:00'))).toBe(1);
    expect(await dueExpiryNotices(db, at('2026-12-19', '09:00'), DEFAULT_BOOKING_RULES)).toHaveLength(0);
    expect(await sendExpiryNotices(db, at('2026-12-19', '09:00'))).toBe(0);
    const [n] = await noticesOf(sofia, 'paquete_vence');
    expect(n).toMatchObject({ title: 'Tu paquete vence el 23 dic', body: 'Te quedan 12 de 12 clases', href: '/paquetes' });
  });

  it('si una pausa recorre el vencimiento, vuelve a avisar con la fecha nueva', async () => {
    await sendExpiryNotices(db, at('2026-12-18', '09:00'));
    await db.update(studentPackage).set({ expiresOn: '2026-12-25' }).where(eq(studentPackage.id, pkg));
    expect(await dueExpiryNotices(db, at('2026-12-20', '09:00'), DEFAULT_BOOKING_RULES)).toHaveLength(1);
    expect(await sendExpiryNotices(db, at('2026-12-20', '09:00'))).toBe(1);
    expect((await noticesOf(sofia, 'paquete_vence')).map((x) => x.title).sort()).toEqual(['Tu paquete vence el 23 dic', 'Tu paquete vence el 25 dic']);
  });

  it('no sale con el paquete en ceros ni ya vencido; con el Ilimitado sí', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    await sendExpiryNotices(db, at('2026-12-20', '09:00'));
    expect(await noticesOf(ana, 'paquete_vence')).toHaveLength(0);
    expect((await noticesOf(vero, 'paquete_vence'))[0].body).toBe('Aprovecha tus clases.');
    await sendExpiryNotices(db, at('2026-12-24', '09:00'));
    expect(await noticesOf(sofia, 'paquete_vence')).toHaveLength(1);
  });
});

describe('el paso del reloj', () => {
  it('corre todas las tareas y repetirlo no duplica nada', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const first = await runBookingTick(db, at('2026-11-25', '18:50'));
    expect(first).toMatchObject({ ofertas: 0, filas: 0, terminadas: 1 });
    const second = await runBookingTick(db, at('2026-11-25', '18:50'));
    expect(second).toMatchObject({ terminadas: 0, recordatorios: 0, vencimientos: 0 });
    expect(await noticesOf(sofia, 'meta')).toHaveLength(1);
  });

  it('con todo a la vez, la segunda vuelta a la misma hora no hace nada', async () => {
    const X = at('2026-11-25', '18:50');
    await makeSlots(db, [{ weekday: 5, startTime: '09:00', coachId: studio.coachId }]); // sábado
    // Una oferta que se acaba a las 6:50 PM, en la clase del jueves.
    const jueves = await makeClass(db, studio, '2026-11-26', '18:00');
    const llenaJ = await fillClass(db, jueves, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const sofiaEntry = (await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: jueves }, NOW)).entryId;
    const marianaEntry = (await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: jueves }, NOW)).entryId;
    await cancelBooking(db, alumna(llenaJ[0].studentId), { studentId: llenaJ[0].studentId, bookingId: llenaJ[0].bookingId }, new Date(X.getTime() - 30 * MIN));
    // Una clase llena que empezó a las 6:00 PM y ya terminó, con su fila abierta.
    const hoy = await makeClass(db, studio, '2026-11-25', '18:00');
    await fillClass(db, hoy, NOW);
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const anaEntry = (await joinWaitlist(db, alumna(ana), { studentId: ana, classId: hoy }, NOW)).entryId;
    // Una clase a las 9:00 PM: le toca su recordatorio.
    const noche = await makeClass(db, studio, '2026-11-25', '21:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: noche }, NOW);
    // Un paquete que vence el 26 de noviembre.
    const lu = await makeStudent(db, 'Lu');
    await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '12', startsOn: '2026-10-27' }, NOW);

    const first = await runBookingTick(db, X);
    // Los sábados 28 de noviembre y 5 de diciembre, dentro de los 14 días.
    expect(first).toEqual({ clases: 2, extras: 0, apartados: 0, ofertas: 1, lugares: 0, filas: 1, terminadas: 1, recordatorios: 1, vencimientos: 1, pausas: 0, revisar_web: 0, web: 0 });
    expect(await statusOf(sofiaEntry)).toBe('vencida');
    expect(await statusOf(marianaEntry)).toBe('ofrecida');
    expect(await statusOf(anaEntry)).toBe('vencida');

    const snapshot = async () => ({
      notices: (await db.select({ id: studentNotification.id }).from(studentNotification)).length,
      sessions: (await db.select({ id: classSession.id }).from(classSession)).length,
      bookings: (await db.select({ id: booking.id, s: booking.status }).from(booking)).map((b) => `${b.id}:${b.s}`).sort(),
      entries: (await db.select({ id: waitlistEntry.id, s: waitlistEntry.status }).from(waitlistEntry)).map((e) => `${e.id}:${e.s}`).sort(),
    });
    const before = await snapshot();
    const second = await runBookingTick(db, X);
    expect(second).toEqual({ clases: 0, extras: 0, apartados: 0, ofertas: 0, lugares: 0, filas: 0, terminadas: 0, recordatorios: 0, vencimientos: 0, pausas: 0, revisar_web: 0, web: 0 });
    expect(await snapshot()).toEqual(before);
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
    expect(await noticesOf(sofia, 'recordatorio')).toHaveLength(1);
    expect(await noticesOf(lu, 'paquete_vence')).toHaveLength(1);
  });

  it('arranca una sola vez por proceso', () => {
    // El primer paso corre en esta base, que ninguna otra prueba usa.
    const own = db;
    try {
      expect(startBookingClock(() => own)).toBe(true);
      expect(startBookingClock(() => own)).toBe(false);
    } finally {
      stopBookingClock();
    }
    expect(startBookingClock(() => own)).toBe(true);
    stopBookingClock();
  });

  it('solo un proceso toma cada minuto', async () => {
    expect(await claimBookingTick(db, NOW)).toBe(true);
    expect(await claimBookingTick(db, new Date(NOW.getTime() + 10_000))).toBe(false);
    expect(await claimBookingTick(db, new Date(NOW.getTime() + 60_000))).toBe(true);
  });
});
