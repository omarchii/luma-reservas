import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, setting, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { claseEstado } from '@/lib/alumna/mis-clases-vista';
import { deliverPending, type DeliveryDeps } from '@/lib/avisos/entrega';
import { deliverableUntil } from '@/lib/avisos/vigencia';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { changeClassCoach, moveClass, moveClassInTx } from '@/lib/booking/class-move';
import { balanceOf, inBookingTx, lockClass, notifyStudent } from '@/lib/booking/core';
import { moveBooking } from '@/lib/booking/move';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
import type { EmailMessage } from '@/lib/email/drivers';
import { entregaDeAvisos } from '@/lib/equipo/entrega';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, NOW);
});

describe('mover una clase', () => {
  it('cambia la hora el mismo día, guarda la de antes y avisa a cada alumna', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ startsAt: at('2026-11-25', '09:00'), movedFrom: at('2026-11-25', '08:00'), movedAt: at('2026-11-24', '10:00'), localDate: '2026-11-25' });
    const avisos = (await db.select().from(studentNotification)).filter((n) => n.kind === 'clase_movida');
    expect(avisos).toHaveLength(5);
    expect(avisos[0]).toMatchObject({ title: 'Tu clase cambió de hora', body: 'Ahora es el Mié 25 nov · 9:00 AM con Gaby; antes era a las 8:00 AM. Si no te queda, cancélala sin costo.' });
  });

  it('movida dos veces: `moved_from` se queda con la hora de origen y `moved_at` con la última vez', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, at('2026-11-24', '11:00'));
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ startsAt: at('2026-11-25', '10:00'), movedFrom: at('2026-11-25', '08:00'), movedAt: at('2026-11-24', '11:00') });
    const avisos = (await db.select().from(studentNotification)).filter((n) => n.kind === 'clase_movida' && n.studentId === llena[0].studentId);
    expect(avisos).toHaveLength(2);
  });

  it('una lista ya marcada se borra al moverla: la falta de la hora vieja no cuenta para la nueva', async () => {
    await db.update(booking).set({ attendance: 'falta', attendanceAt: at('2026-11-25', '07:40') }).where(eq(booking.id, llena[0].bookingId));
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, at('2026-11-25', '07:45'));
    const [b] = await db.select().from(booking).where(eq(booking.id, llena[0].bookingId));
    expect(b).toMatchObject({ status: 'reservada', attendance: null, attendanceAt: null, attendanceBy: null });
  });

  it('quien reservó antes de que se moviera cancela sin costo aunque falten menos de 6 horas; quien reservó después, no', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const ella = llena[0];
    const r = await cancelBooking(db, alumna(ella.studentId), { studentId: ella.studentId, bookingId: ella.bookingId }, at('2026-11-25', '07:00'));
    expect(r.kind).toBe('a_tiempo');
    const [b] = await db.select().from(booking).where(eq(booking.id, ella.bookingId));
    expect(await balanceOf(db, b.packageId)).toBe(12);
    const nueva = await makeStudent(db, 'Nueva');
    await grantPackage(db, SISTEMA, { studentId: nueva, typeKey: '12' }, NOW);
    const nb = await book(db, alumna(nueva), { studentId: nueva, classId: cls }, at('2026-11-25', '06:00'));
    expect((await cancelBooking(db, alumna(nueva), { studentId: nueva, bookingId: nb.bookingId, expected: 'tarde' }, at('2026-11-25', '07:00'))).kind).toBe('tarde');
  });

  it('Mis clases le ofrece cancelar a tiempo y cambiar de clase, sin «Faltan menos de 6 horas» y con hasta cuándo = la hora de la clase', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const m = await loadMisClases(db, llena[0].studentId, at('2026-11-25', '07:00'));
    expect(m.proximas[0].puede).toEqual({ cambiarLugar: true, cancelar: 'a_tiempo', cambiarClase: true });
    expect(m.proximas[0].cambiaHasta).toEqual(at('2026-11-25', '09:00'));
    expect(claseEstado(m.proximas[0], 6)).toBeNull();
    const cambio = await loadCambio(db, llena[0].studentId, llena[0].bookingId, at('2026-11-25', '07:00'));
    expect(cambio).not.toBeNull();
    expect(cambio!.cerrado ?? null).toBeNull(); // a tiempo: no dice «Faltan menos de 6 horas para tu clase…»
  });

  it('avisa a la fila de espera con su propio texto', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const [n] = (await db.select().from(studentNotification)).filter((x) => x.kind === 'espera_movida');
    expect(n).toMatchObject({ studentId: sofia, title: 'Cambió la hora de la clase', body: 'La clase en la que esperas lugar ahora es el Mié 25 nov · 9:00 AM con Gaby. Sigues en la lista.' });
  });

  it('una oferta en pie: si la reserva ya quedó cerrada con la hora nueva (solo el horario de siempre llega ahí), vuelve a esperar con su turno y sin «Se acabó el tiempo»', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    const tarde = await makeClass(db, studio, '2026-11-26', '18:00');
    const enTarde = await fillClass(db, tarde, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: tarde }, NOW);
    await cancelBooking(db, alumna(enTarde[0].studentId), { studentId: enTarde[0].studentId, bookingId: enTarde[0].bookingId }, at('2026-11-26', '08:00'));
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0].status).toBe('ofrecida');
    // (El 26, para no chocar con `cls`, que es el 25 a las 8:00.) A las 8:10 se mueve a las 9:00: con 60 min de cierre, la reserva ya cerró (8:00).
    // A mano (desde Clases) ya no se puede (bloque 8, duda 1 del 2026-12-11); el horario de siempre sí la mueve (`manual: false`).
    await expect(moveClass(db, SISTEMA, { classId: tarde, time: '09:00' }, at('2026-11-26', '08:10'))).rejects.toThrow(
      'A esa hora ya no se puede reservar: las reservas cierran 60 minutos antes de la clase.',
    );
    await inBookingTx(db, async (tx) => moveClassInTx(tx, SISTEMA, await lockClass(tx, tarde), '09:00', at('2026-11-26', '08:10'), { manual: false }));
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0]).toMatchObject({ status: 'esperando', reformerId: null, offerExpiresAt: null });
    expect((await db.select().from(studentNotification)).filter((x) => x.kind === 'tiempo_acabado')).toHaveLength(0);
  });

  it('una oferta en pie no pasa del nuevo cierre', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 15 } });
    const tarde = await makeClass(db, studio, '2026-11-26', '18:00');
    const enTarde = await fillClass(db, tarde, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: tarde }, NOW);
    await cancelBooking(db, alumna(enTarde[0].studentId), { studentId: enTarde[0].studentId, bookingId: enTarde[0].bookingId }, at('2026-11-26', '08:00'));
    // La oferta dura 30 min (hasta las 8:30); la clase pasa a las 8:40 y la reserva cierra a las 8:25.
    await moveClass(db, SISTEMA, { classId: tarde, time: '08:40' }, at('2026-11-26', '08:05'));
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0]).toMatchObject({ status: 'ofrecida', offerExpiresAt: at('2026-11-26', '08:25') });
  });

  it('no a una hora con otra clase, ni ya empezada, ni a una hora pasada', async () => {
    await makeClass(db, studio, '2026-11-25', '09:00');
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '09:30' }, NOW)).rejects.toThrow('A esa hora ya hay otra clase.');
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '07:00' }, at('2026-11-25', '08:10'))).rejects.toThrow('Esta clase ya empezó.');
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '06:00' }, at('2026-11-25', '07:00'))).rejects.toThrow('Esa hora ya pasó.');
  });

  it('los avisos de la clase movida salen mientras la reserva o la fila sigan en pie, hasta que empieza', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const ns = await db.select().from(studentNotification);
    const movida = ns.find((n) => n.kind === 'clase_movida' && n.studentId === llena[0].studentId)!;
    const fila = ns.find((n) => n.kind === 'espera_movida')!;
    const now = at('2026-11-24', '11:00');
    expect(await deliverableUntil(db, movida, now)).toEqual(at('2026-11-25', '09:00'));
    expect(await deliverableUntil(db, fila, now)).toEqual(at('2026-11-25', '09:00'));
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, now);
    await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId }, now);
    expect(await deliverableUntil(db, movida, now)).toBeNull();
    expect(await deliverableUntil(db, fila, now)).toBeNull();
  });

  it('a quién le llegó «Tu clase cambió de hora»: la que canceló sin costo después ya no sale como «no le llegó»', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const ella = llena[0];
    await cancelBooking(db, alumna(ella.studentId), { studentId: ella.studentId, bookingId: ella.bookingId }, at('2026-11-24', '10:01'));
    // La vuelta de envíos la encuentra cancelada: su aviso queda vencido por los dos canales.
    await db
      .update(studentNotification)
      .set({ deliveredAt: at('2026-11-24', '10:02'), emailResult: 'vencido', pushResult: 'vencido' })
      .where(and(eq(studentNotification.studentId, ella.studentId), eq(studentNotification.kind, 'clase_movida')));
    const r = await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'clase_movida' }, at('2026-11-24', '10:05'));
    expect(r).toHaveLength(4);
    expect(r.map((x) => x.alumna.id)).not.toContain(ella.studentId);
    expect(r.every((x) => x.estado === 'enviando')).toBe(true);
  });

  it('movida dos veces antes de que saliera el primer aviso: el primero ya no sale (diría una hora vieja) y el segundo sí', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, at('2026-11-24', '10:05'));
    const ns = await db.select().from(studentNotification);
    const suyos = ns.filter((n) => n.kind === 'clase_movida' && n.studentId === llena[0].studentId).sort((a, b) => a.dedupeKey.localeCompare(b.dedupeKey));
    const fila = ns.filter((n) => n.kind === 'espera_movida').sort((a, b) => a.dedupeKey.localeCompare(b.dedupeKey));
    expect(suyos).toHaveLength(2);
    expect(fila).toHaveLength(2);
    const now = at('2026-11-24', '10:06');
    expect(await deliverableUntil(db, suyos[0], now)).toBeNull();
    expect(await deliverableUntil(db, suyos[1], now)).toEqual(at('2026-11-25', '10:00'));
    expect(await deliverableUntil(db, fila[0], now)).toBeNull();
    expect(await deliverableUntil(db, fila[1], now)).toEqual(at('2026-11-25', '10:00'));
  });

  it('«Reserva confirmada» (del estudio) y el recordatorio que no habían salido cuando se movió la clase ya no salen (dirían la hora de antes); los de después, sí', async () => {
    const etiqueta = { when: 'Mié 25 nov · 8:00 AM', time: '8:00 AM', coach: 'Gaby' };
    const deLaAlumna = async (studentId: string, kind: string) => (await db.select().from(studentNotification)).find((n) => n.studentId === studentId && n.kind === kind)!;
    await notifyStudent(db, llena[0].studentId, notices.recordatorio(llena[0].bookingId, etiqueta, 1, '2026-11-25', '2026-11-24'));
    await notifyStudent(db, llena[0].studentId, notices.reservaHecha(llena[0].bookingId, etiqueta, 1));
    const hecha = await deLaAlumna(llena[0].studentId, 'reserva_hecha');
    const recordatorio = await deLaAlumna(llena[0].studentId, 'recordatorio');
    expect(await deliverableUntil(db, hecha, NOW)).not.toBeNull();
    expect(await deliverableUntil(db, recordatorio, NOW)).not.toBeNull();
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    expect(await deliverableUntil(db, hecha, at('2026-11-24', '10:01'))).toBeNull();
    expect(await deliverableUntil(db, recordatorio, at('2026-11-24', '10:01'))).toBeNull();
    // Los que se crean después del movimiento ya dicen la hora nueva: sí salen.
    await notifyStudent(db, llena[1].studentId, notices.recordatorio(llena[1].bookingId, { ...etiqueta, when: 'Mié 25 nov · 9:00 AM', time: '9:00 AM' }, 2, '2026-11-25', '2026-11-24'));
    expect(await deliverableUntil(db, await deLaAlumna(llena[1].studentId, 'recordatorio'), at('2026-11-24', '10:01'))).toEqual(at('2026-11-25', '09:00'));
    await cancelBooking(db, alumna(llena[2].studentId), { studentId: llena[2].studentId, bookingId: llena[2].bookingId }, at('2026-11-24', '10:02'));
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await book(db, SISTEMA, { studentId: sofia, classId: cls }, at('2026-11-24', '10:03'));
    expect(await deliverableUntil(db, await deLaAlumna(sofia, 'reserva_hecha'), at('2026-11-24', '10:04'))).not.toBeNull();
  });

  it('«El estudio cambió tu reserva» que no había salido cuando se movió la clase ya no sale; el de después, sí', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const deLaAlumna = async (studentId: string, kind: string) =>
      (await db.select().from(studentNotification)).filter((n) => n.studentId === studentId && n.kind === kind).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const recepcion = { kind: 'equipo' as const, id: (await makeEquipo(db, 'recepcion')).id };
    // El estudio cambia la reserva de Llena 1 a la otra clase; luego mueve esa clase.
    const r = await moveBooking(db, recepcion, { studentId: llena[0].studentId, bookingId: llena[0].bookingId, toClassId: otra }, NOW);
    const [cambio] = await deLaAlumna(llena[0].studentId, 'reserva_cambiada');
    expect(cambio.dedupeKey.split(':')[1]).toBe(r.bookingId);
    expect(await deliverableUntil(db, cambio, NOW)).not.toBeNull();
    await moveClass(db, SISTEMA, { classId: otra, time: '09:00' }, at('2026-11-24', '10:00'));
    expect(await deliverableUntil(db, cambio, at('2026-11-24', '10:01'))).toBeNull();
    // Llena 2 cambia a la otra clase ya movida: su aviso dice la hora nueva y sí sale.
    await moveBooking(db, recepcion, { studentId: llena[1].studentId, bookingId: llena[1].bookingId, toClassId: otra }, at('2026-11-24', '10:02'));
    const [despues] = await deLaAlumna(llena[1].studentId, 'reserva_cambiada');
    expect(await deliverableUntil(db, despues, at('2026-11-24', '10:03'))).toEqual(at('2026-11-26', '09:00'));
  });

  it('no a una hora en que terminaría al día siguiente', async () => {
    await expect(moveClass(db, SISTEMA, { classId: cls, time: '23:30' }, NOW)).rejects.toThrow('A esa hora la clase terminaría al día siguiente. Elige una más temprano.');
    // 23:10 + 50 min = medianoche justa: sí.
    await moveClass(db, SISTEMA, { classId: cls, time: '23:10' }, NOW);
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].startsAt).toEqual(at('2026-11-25', '23:10'));
  });

  it('cambiar de clase (moveBooking) desde una clase movida, a menos de 6 horas: sin costo y el saldo igual', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const ella = llena[0];
    const [b] = await db.select().from(booking).where(eq(booking.id, ella.bookingId));
    const antes = await balanceOf(db, b.packageId);
    const r = await moveBooking(db, alumna(ella.studentId), { studentId: ella.studentId, bookingId: ella.bookingId, toClassId: otra }, at('2026-11-25', '07:00'));
    expect(r.paquete).toBe('mismo');
    expect(await balanceOf(db, b.packageId)).toBe(antes);
    expect((await db.select().from(booking).where(eq(booking.id, ella.bookingId)))[0].status).toBe('cancelada');
  });

  it('quien reservó entre dos movimientos cancela sin costo tras el segundo', async () => {
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    await cancelBooking(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId }, at('2026-11-24', '10:30'));
    const nueva = await makeStudent(db, 'Nueva');
    await grantPackage(db, SISTEMA, { studentId: nueva, typeKey: '12' }, NOW);
    const nb = await book(db, alumna(nueva), { studentId: nueva, classId: cls }, at('2026-11-24', '11:00'));
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, at('2026-11-24', '12:00'));
    expect((await cancelBooking(db, alumna(nueva), { studentId: nueva, bookingId: nb.bookingId }, at('2026-11-25', '07:00'))).kind).toBe('a_tiempo');
    const [b] = await db.select().from(booking).where(eq(booking.id, nb.bookingId));
    expect(await balanceOf(db, b.packageId)).toBe(12);
  });

  it('una oferta en pie cuando la clase se mueve más tarde: conserva su vencimiento, no se alarga', async () => {
    const tarde = await makeClass(db, studio, '2026-11-26', '18:00');
    const enTarde = await fillClass(db, tarde, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: tarde }, NOW);
    await cancelBooking(db, alumna(enTarde[0].studentId), { studentId: enTarde[0].studentId, bookingId: enTarde[0].bookingId }, at('2026-11-26', '08:00'));
    const [antes] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId));
    expect(antes.status).toBe('ofrecida');
    await moveClass(db, SISTEMA, { classId: tarde, time: '20:00' }, at('2026-11-26', '08:05'));
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0]).toMatchObject({ status: 'ofrecida', offerExpiresAt: antes.offerExpiresAt });
  });
});

describe('cambiar la coach de un día', () => {
  it('cambia solo esa clase y avisa a quien tiene lugar', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, NOW);
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].coachId).toBe(mary.id);
    expect((await db.select().from(classSession).where(eq(classSession.id, otra)))[0].coachId).toBe(studio.coachId);
    const avisos = (await db.select().from(studentNotification)).filter((n) => n.kind === 'coach_cambiada');
    expect(avisos).toHaveLength(5);
    expect(avisos[0].body).toBe('Mié 25 nov · 8:00 AM: ahora te da la clase Mary Tere.'); // `coachShortName`: con dos palabras, completo
    expect(avisos[0].dedupeKey).toMatch(/^coach:[0-9a-f-]+:\d+$/);
  });

  it('no a la misma, ni a alguien quitado del equipo, ni a una fundadora que no da clases', async () => {
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: studio.coachId }, NOW)).rejects.toThrow('Ya es su coach.');
    const [ida] = await db.insert(teamMember).values({ name: 'Ida', role: 'Instructora', kind: 'instructora', sortOrder: 3, removedAt: NOW }).returning();
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: ida.id }, NOW)).rejects.toThrow('No encontramos a esa coach.');
    const [xime] = await db.insert(teamMember).values({ name: 'Ximena', role: 'Co-Fundadora', kind: 'fundadora', sortOrder: 4 }).returning();
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: xime.id }, NOW)).rejects.toThrow('No encontramos a esa coach.');
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: 'no-es-uuid' }, NOW)).rejects.toThrow('No encontramos a esa coach.');
  });

  it('no ya empezada ni cancelada, ni a una coach que ya da otra clase a esa hora', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    // Ya terminada no (a media clase sí: casos de Fable del panel, 5).
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, at('2026-11-25', '08:50'))).rejects.toThrow('Esta clase ya terminó.');
    const suya = await makeClass(db, studio, '2026-11-25', '08:30');
    await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, suya));
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, NOW)).rejects.toThrow('Mary Tere ya da otra clase a esa hora.');
    // Si esa otra clase se canceló, ya no choca.
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, suya));
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, NOW);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    await expect(changeClassCoach(db, SISTEMA, { classId: cls, coachId: studio.coachId }, NOW)).rejects.toThrow('Esta clase ya estaba cancelada.');
  });

  it('la lista ya marcada se queda: la clase es a la misma hora', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await db.update(booking).set({ attendance: 'llego', attendanceAt: at('2026-11-25', '07:40') }).where(eq(booking.id, llena[0].bookingId));
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, at('2026-11-25', '07:45'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0]).toMatchObject({ status: 'reservada', attendance: 'llego' });
  });

  it('a quién le llegó «Cambió tu coach»: solo las reservas en pie', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, at('2026-11-24', '10:00'));
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, at('2026-11-24', '10:01'));
    const r = await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'coach_cambiada' }, at('2026-11-24', '10:05'));
    expect(r).toHaveLength(4);
    expect(r.map((x) => x.alumna.id)).not.toContain(llena[0].studentId);
  });
});

describe('«Cambió tu coach»: solo sale el del último cambio', () => {
  const coachAviso = async (studentId: string) =>
    (await db.select().from(studentNotification)).filter((n) => n.kind === 'coach_cambiada' && n.studentId === studentId).sort((a, b) => a.dedupeKey.localeCompare(b.dedupeKey));
  const nuevaCoach = async (name: string, extra: { visible?: boolean } = {}) =>
    (await db.insert(teamMember).values({ name, role: 'Instructora', kind: 'instructora', sortOrder: 5, ...extra }).returning())[0];

  it('si después se mueve la clase, ya no sale («Tu clase cambió de hora» nombra a la coach nueva)', async () => {
    const mary = await nuevaCoach('Mary Tere');
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, at('2026-11-24', '10:00'));
    const [n] = await coachAviso(llena[0].studentId);
    expect(await deliverableUntil(db, n, at('2026-11-24', '10:01'))).toEqual(at('2026-11-25', '08:00'));
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:02'));
    expect(await deliverableUntil(db, n, at('2026-11-24', '10:03'))).toBeNull();
  });

  it('movida y luego cambiada la coach: salen los dos avisos; el de la hora (correo siempre) no sale vencido aunque nombre a la de antes', async () => {
    const mary = await nuevaCoach('Mary Tere');
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, at('2026-11-24', '10:02'));
    const deLaAlumna = async (kind: string) => (await db.select().from(studentNotification)).find((n) => n.kind === kind && n.studentId === llena[0].studentId)!;
    const movida = await deLaAlumna('clase_movida');
    // Decidido en la revisión final: el de la hora dice la hora nueva y «sin costo» aunque nombre a la coach de antes;
    // «Cambió tu coach» llega después y lo corrige.
    expect(movida.body).toContain('con Gaby');
    expect(await deliverableUntil(db, movida, at('2026-11-24', '10:03'))).toEqual(at('2026-11-25', '09:00'));
    const coach = await deLaAlumna('coach_cambiada');
    expect(coach.body).toBe('Mié 25 nov · 9:00 AM: ahora te da la clase Mary Tere.');
    expect(await deliverableUntil(db, coach, at('2026-11-24', '10:03'))).toEqual(at('2026-11-25', '09:00'));
    // La vuelta de envíos: el correo «siempre» de la hora sale, no queda vencido.
    const emails: EmailMessage[] = [];
    const deps: DeliveryDeps = {
      sendEmail: async (m) => {
        emails.push(m);
      },
      push: null,
      origin: 'https://reservas.lumapilates.mx',
      assetsBase: 'https://app.lumapilates.mx/correo',
      clock: () => 0,
    };
    await deliverPending(db, at('2026-11-24', '10:03'), deps);
    expect((await deLaAlumna('clase_movida')).emailResult).toBe('enviado');
    expect((await deLaAlumna('coach_cambiada')).emailResult).not.toBe('vencido');
    // A quién no le llegó cuenta los dos.
    const duena = await makeEquipo(db, 'duena');
    expect(await entregaDeAvisos(db, duena, { classId: cls, tipo: 'clase_movida' }, at('2026-11-24', '10:04'))).toHaveLength(5);
    expect(await entregaDeAvisos(db, duena, { classId: cls, tipo: 'coach_cambiada' }, at('2026-11-24', '10:04'))).toHaveLength(5);
  });

  it('dos cambios seguidos: solo el último', async () => {
    const mary = await nuevaCoach('Mary Tere');
    const ross = await nuevaCoach('Ross');
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, at('2026-11-24', '10:00'));
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: ross.id }, at('2026-11-24', '10:05'));
    const [primero, segundo] = await coachAviso(llena[0].studentId);
    expect(segundo.body).toBe('Mié 25 nov · 8:00 AM: ahora te da la clase Ross.');
    expect(await deliverableUntil(db, primero, at('2026-11-24', '10:06'))).toBeNull();
    expect(await deliverableUntil(db, segundo, at('2026-11-24', '10:06'))).toEqual(at('2026-11-25', '08:00'));
  });

  it('si después cancela, ya no sale', async () => {
    const mary = await nuevaCoach('Mary Tere');
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, at('2026-11-24', '10:00'));
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, at('2026-11-24', '10:01'));
    const [n] = await coachAviso(llena[0].studentId);
    expect(await deliverableUntil(db, n, at('2026-11-24', '10:02'))).toBeNull();
  });

  it('quien espera en la fila no recibe «Cambió tu coach»', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const mary = await nuevaCoach('Mary Tere');
    expect((await changeClassCoach(db, SISTEMA, { classId: cls, coachId: mary.id }, NOW)).notified).toBe(5);
    expect(await coachAviso(sofia)).toHaveLength(0);
  });

  it('una coach que no sale en la web (`visible` en falso) sí se puede asignar', async () => {
    const oculta = await nuevaCoach('Andy', { visible: false });
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: oculta.id }, NOW);
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].coachId).toBe(oculta.id);
  });
});
