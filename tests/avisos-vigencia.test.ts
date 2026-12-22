import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, setting, studentNotification, waitlistEntry } from '@/db/schema';
import { MAX_AGE_MS, deliverableUntil } from '@/lib/avisos/vigencia';
import { book } from '@/lib/booking/book';
import { moveClass } from '@/lib/booking/class-move';
import { notifyStudent } from '@/lib/booking/core';
import { moveBooking } from '@/lib/booking/move';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let sofia: string;
const NOW = at('2026-11-23', '10:00');
const aviso = (kind: string, dedupeKey: string, createdAt = NOW) => ({ kind, dedupeKey, createdAt });

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

describe('el recordatorio', () => {
  it('sirve hasta que empieza la clase, si la reserva sigue en pie', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await deliverableUntil(db, aviso('recordatorio', `recordatorio:${bookingId}`), at('2026-11-23', '15:00'))).toEqual(at('2026-11-23', '18:00'));
    expect(await deliverableUntil(db, aviso('recordatorio', `recordatorio:${bookingId}`), at('2026-11-23', '18:00'))).toBeNull();
  });

  it('ya no sirve si canceló o si el estudio canceló la clase', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect(await deliverableUntil(db, aviso('recordatorio', `recordatorio:${bookingId}`), NOW)).toBeNull();
    await db.update(classSession).set({ status: 'programada' }).where(eq(classSession.id, cls));
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, bookingId));
    expect(await deliverableUntil(db, aviso('recordatorio', `recordatorio:${bookingId}`), NOW)).toBeNull();
  });

  it('no tiene tope de 24 horas: su límite es la clase', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const hace2Dias = at('2026-11-21', '10:00');
    expect(await deliverableUntil(db, aviso('recordatorio', `recordatorio:${bookingId}`, hace2Dias), at('2026-11-23', '15:00'))).toEqual(at('2026-11-23', '18:00'));
  });
});

describe('la reserva hecha, cambiada o cancelada por el estudio', () => {
  it('la hecha o cambiada ya no sirve si la reserva no sigue en pie', async () => {
    const cls = await makeClass(db, studio, '2026-11-27', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, bookingId));
    expect(await deliverableUntil(db, aviso('reserva_hecha', `reserva:${bookingId}`), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('reserva_cambiada', `cambio:${bookingId}:123`), NOW)).toBeNull();
    // «El estudio canceló tu clase» sí sale con la clase cancelada: es justo lo que avisa.
    await db.update(booking).set({ status: 'reservada' }).where(eq(booking.id, bookingId));
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect(await deliverableUntil(db, aviso('reserva_hecha', `reserva:${bookingId}`), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('clase_cancelada', `cancelada:${bookingId}`), NOW)).toEqual(new Date(NOW.getTime() + MAX_AGE_MS));
  });

  it('sirve hasta la clase o 24 horas, lo que pase antes', async () => {
    const lejos = await makeClass(db, studio, '2026-11-27', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW);
    expect(await deliverableUntil(db, aviso('reserva_hecha', `reserva:${bookingId}`), NOW)).toEqual(new Date(NOW.getTime() + MAX_AGE_MS));
    expect(await deliverableUntil(db, aviso('reserva_cambiada', `cambio:${bookingId}:123`), NOW)).toEqual(new Date(NOW.getTime() + MAX_AGE_MS));
    const hoy = await makeClass(db, studio, '2026-11-23', '18:00');
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: hoy }, NOW);
    expect(await deliverableUntil(db, aviso('clase_cancelada', `cancelada:${r.bookingId}`), NOW)).toEqual(at('2026-11-23', '18:50'));
  });

  it('«El estudio canceló tu clase» sale aunque la clase ya haya empezado, hasta que termina', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    const aviso1 = aviso('clase_cancelada', `cancelada:${bookingId}`, at('2026-11-23', '18:10'));
    expect(await deliverableUntil(db, aviso1, at('2026-11-23', '18:20'))).toEqual(at('2026-11-23', '18:50'));
    expect(await deliverableUntil(db, aviso1, at('2026-11-23', '18:50'))).toBeNull();
  });

  it('«El estudio cambió tu reserva» apunta a la reserva nueva y sale aunque la vieja quede cancelada', async () => {
    const vieja = await makeClass(db, studio, '2026-11-27', '18:00');
    const nueva = await makeClass(db, studio, '2026-11-26', '18:00');
    const { bookingId: viejaId } = await book(db, alumna(sofia), { studentId: sofia, classId: vieja }, NOW);
    const { bookingId: nuevaId } = await moveBooking(db, { kind: 'equipo', id: (await makeEquipo(db, 'recepcion')).id }, { studentId: sofia, bookingId: viejaId, toClassId: nueva }, NOW);
    const [vieja2] = await db.select({ status: booking.status }).from(booking).where(eq(booking.id, viejaId));
    expect(vieja2?.status).toBe('cancelada');
    const [n] = await db
      .select({ kind: studentNotification.kind, dedupeKey: studentNotification.dedupeKey })
      .from(studentNotification)
      .where(and(eq(studentNotification.studentId, sofia), eq(studentNotification.kind, 'reserva_cambiada')));
    if (!n) throw new Error('No entró «El estudio cambió tu reserva» a la bandeja.');
    expect(n.dedupeKey.split(':')[1]).toBe(nuevaId);
    // created_at lo pone la base con su reloj; aquí se fija en NOW, como si hubiera entrado al cambiar.
    expect(await deliverableUntil(db, aviso(n.kind, n.dedupeKey), NOW)).toEqual(new Date(NOW.getTime() + MAX_AGE_MS));
  });
});

describe('la lista de espera', () => {
  it('«Se liberó tu lugar» sirve mientras la oferta siga en pie', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const vence = at('2026-11-23', '10:30');
    await db.update(waitlistEntry).set({ status: 'ofrecida', offerExpiresAt: vence }).where(eq(waitlistEntry.id, entryId));
    expect(await deliverableUntil(db, aviso('lugar_liberado', `liberado:${entryId}`), NOW)).toEqual(vence);
    await db.update(waitlistEntry).set({ status: 'aceptada' }).where(eq(waitlistEntry.id, entryId));
    expect(await deliverableUntil(db, aviso('lugar_liberado', `liberado:${entryId}`), NOW)).toBeNull();
  });

  it('«Se liberó tu lugar» de otra oferta a la misma fila ya no sirve; el de esta, hasta su hora; sin hora en la clave, como antes (G18)', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const vence = at('2026-11-23', '10:30');
    await db.update(waitlistEntry).set({ status: 'ofrecida', offeredAt: NOW, offerExpiresAt: vence }).where(eq(waitlistEntry.id, entryId));
    expect(await deliverableUntil(db, aviso('lugar_liberado', `liberado:${entryId}:${NOW.getTime()}`), NOW)).toEqual(vence);
    expect(await deliverableUntil(db, aviso('lugar_liberado', `liberado:${entryId}:${NOW.getTime() - 20 * 60_000}`), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('lugar_liberado', `liberado:${entryId}`), NOW)).toEqual(vence);
  });

  it('«Se liberó tu lugar» ya no sirve pasada su hora, aunque la fila siga «ofrecida»', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    // El reloj todavía no la pasó a «vencida».
    await db.update(waitlistEntry).set({ status: 'ofrecida', offerExpiresAt: at('2026-11-23', '09:30') }).where(eq(waitlistEntry.id, entryId));
    expect(await deliverableUntil(db, aviso('lugar_liberado', `liberado:${entryId}`), NOW)).toBeNull();
  });

  it('«Se acabó el tiempo» sirve hasta la clase', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await deliverableUntil(db, aviso('tiempo_acabado', `tiempo:${entryId}`), NOW)).toEqual(at('2026-11-23', '18:00'));
  });

  it('«Se acabó el tiempo» ya no sirve si ella tiene una reserva en pie en esa clase; si la cancela, vuelve a servir', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const llenas = await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const tiempo = aviso('tiempo_acabado', `tiempo:${entryId}`);
    // Su oferta venció y reservó la clase (la misma operación le dio el lugar): el aviso ya no le dice nada.
    await db.update(waitlistEntry).set({ status: 'vencida' }).where(eq(waitlistEntry.id, entryId));
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, llenas[0].bookingId));
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await deliverableUntil(db, tiempo, NOW)).toBeNull();
    // Las reservas de las demás no cuentan; la suya cancelada, tampoco.
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, bookingId));
    expect(await deliverableUntil(db, tiempo, NOW)).toEqual(at('2026-11-23', '18:00'));
  });

  it('«Se acabó el tiempo» ya no sirve con la clase pasada o cancelada', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await deliverableUntil(db, aviso('tiempo_acabado', `tiempo:${entryId}`), at('2026-11-23', '18:00'))).toBeNull();
    expect(await deliverableUntil(db, aviso('tiempo_acabado', `tiempo:${entryId}`), at('2026-11-23', '19:00'))).toBeNull();
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect(await deliverableUntil(db, aviso('tiempo_acabado', `tiempo:${entryId}`), NOW)).toBeNull();
  });

  it('«Se liberó un lugar» (para todas) sirve hasta la clase mientras siga en la fila', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const key = `todas:${entryId}:${NOW.getTime()}`;
    expect(await deliverableUntil(db, aviso('lugar_para_todas', key), NOW)).toEqual(at('2026-11-23', '18:00'));
    // Ya reservó (o salió): ya no sirve.
    await db.update(waitlistEntry).set({ status: 'aceptada' }).where(eq(waitlistEntry.id, entryId));
    expect(await deliverableUntil(db, aviso('lugar_para_todas', key), NOW)).toBeNull();
  });

  it('«Se liberó un lugar» (para todas) sirve solo hasta que se cierra la reserva (cierraMinutos)', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 15 } });
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const key = `todas:${entryId}:${NOW.getTime()}`;
    expect(await deliverableUntil(db, aviso('lugar_para_todas', key), NOW)).toEqual(at('2026-11-23', '17:45'));
    expect(await deliverableUntil(db, aviso('lugar_para_todas', key), at('2026-11-23', '17:45'))).toBeNull();
  });

  it('«Se liberó un lugar» (para todas) armado antes de que el estudio moviera la clase no sale; el de después, sí, aunque las horas del servidor vengan al revés (casos de Fable del panel, 9, y su revisión)', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const label = { when: 'Lun 23 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' };
    // Armado con la clase bloqueada y con un `now` del servidor más tarde que el del movimiento que va después.
    await db.transaction(async (tx) => {
      await notifyStudent(tx, sofia, notices.lugarParaTodas(entryId, cls, label, at('2026-11-23', '10:05')), { horaReal: true });
      await notifyStudent(tx, sofia, notices.lugarParaTodas(entryId, cls, label, at('2026-11-23', '10:05'), true), { horaReal: true });
    });
    await moveClass(db, SISTEMA, { classId: cls, time: '19:00' }, NOW);
    // Y uno armado después, con un `now` del servidor más temprano que los de antes.
    await db.transaction(async (tx) => {
      await notifyStudent(tx, sofia, notices.lugarParaTodas(entryId, cls, label, at('2026-11-23', '10:01')), { horaReal: true });
    });
    const rows = await db.select().from(studentNotification).where(and(eq(studentNotification.studentId, sofia), eq(studentNotification.kind, 'lugar_para_todas')));
    const de = (key: string) => rows.find((r) => r.dedupeKey === key)!;
    expect(await deliverableUntil(db, de(`todas:${entryId}:${at('2026-11-23', '10:05').getTime()}`), NOW)).toBeNull();
    expect(await deliverableUntil(db, de(`todas:${entryId}:${at('2026-11-23', '10:05').getTime()}:r`), NOW)).toBeNull();
    expect(await deliverableUntil(db, de(`todas:${entryId}:${at('2026-11-23', '10:01').getTime()}`), NOW)).toEqual(at('2026-11-23', '19:00'));
    // «Cambió la hora de la clase» de la fila sigue siendo del último movimiento: su clave coincide con `moved_at`.
    const [movida] = await db.select().from(studentNotification).where(and(eq(studentNotification.studentId, sofia), eq(studentNotification.kind, 'espera_movida')));
    expect(await deliverableUntil(db, movida, NOW)).toEqual(at('2026-11-23', '19:00'));
  });
});

describe('«Te anotamos en la lista de espera» (3c, S9)', () => {
  const anotada = async (time: string) => {
    const cls = await makeClass(db, studio, '2026-11-23', time);
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await notifyStudent(db, sofia, notices.esperaAnotada(entryId, cls, 'Lunes 23, 6:00 PM', 'Gaby', 1));
    const [n] = await db.select().from(studentNotification).where(and(eq(studentNotification.studentId, sofia), eq(studentNotification.dedupeKey, `anotada:${entryId}`)));
    return { cls, entryId, n };
  };

  it('sirve hasta que empieza la clase, mientras siga en la lista (esperando o con su lugar ofrecido) y la clase en pie', async () => {
    const { cls, entryId, n } = await anotada('18:00');
    expect(await deliverableUntil(db, n, NOW)).toEqual(at('2026-11-23', '18:00'));
    await db.update(waitlistEntry).set({ status: 'retirada' }).where(eq(waitlistEntry.id, entryId));
    expect(await deliverableUntil(db, n, NOW)).toBeNull();
    await db.update(waitlistEntry).set({ status: 'esperando' }).where(eq(waitlistEntry.id, entryId));
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect(await deliverableUntil(db, n, NOW)).toBeNull();
  });

  it('si después se movió la clase, ya diría la hora de antes: no sale', async () => {
    const { cls, n } = await anotada('18:00');
    await moveClass(db, SISTEMA, { classId: cls, time: '19:00' }, NOW);
    expect(await deliverableUntil(db, n, NOW)).toBeNull();
  });
});

describe('«Cambiamos tu lugar» (un reformer salió de uso)', () => {
  it('sirve hasta la clase mientras la reserva siga en pie, y solo el que nombra el reformer que tiene ahora', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const [r2, r3] = [studio.reformers[1], studio.reformers[2]];
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: r2.id }, NOW);
    const label = { when: 'Lun 23 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' };
    const primero = notices.lugarCambiado(bookingId, cls, label, r2, at('2026-11-23', '10:00'));
    expect(primero).toMatchObject({ kind: 'lugar_cambiado', href: `/clase/${cls}` });
    expect(primero.body).toMatch(/reformer 2\b/);
    await notifyStudent(db, sofia, primero);
    expect(await deliverableUntil(db, aviso('lugar_cambiado', primero.dedupeKey), NOW)).toEqual(at('2026-11-23', '18:00'));
    // El reformer 2 también salió de uso: el aviso de antes ya nombra otro número.
    await db.update(booking).set({ reformerId: r3.id }).where(eq(booking.id, bookingId));
    const segundo = notices.lugarCambiado(bookingId, cls, label, r3, at('2026-11-23', '11:00'));
    expect(await notifyStudent(db, sofia, segundo)).toBe(true);
    expect(await deliverableUntil(db, aviso('lugar_cambiado', primero.dedupeKey), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('lugar_cambiado', segundo.dedupeKey), NOW)).toEqual(at('2026-11-23', '18:00'));
    expect(await deliverableUntil(db, aviso('lugar_cambiado', segundo.dedupeKey), at('2026-11-23', '18:00'))).toBeNull();
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, bookingId));
    expect(await deliverableUntil(db, aviso('lugar_cambiado', segundo.dedupeKey), NOW)).toBeNull();
  });

  it('dos cambios guardados en el orden contrario a su hora, o en el mismo milisegundo: sale el que nombra su reformer de ahora (M1)', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const [r4, r5] = [studio.reformers[3], studio.reformers[4]];
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: r5.id }, NOW);
    const label = { when: 'Lun 23 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' };
    const mismaHora = at('2026-11-23', '10:00');
    const viejo = notices.lugarCambiado(bookingId, cls, label, r4, mismaHora);
    const bueno = notices.lugarCambiado(bookingId, cls, label, r5, mismaHora);
    expect(await notifyStudent(db, sofia, viejo)).toBe(true);
    expect(await notifyStudent(db, sofia, bueno)).toBe(true); // misma hora, otra clave
    expect(await deliverableUntil(db, aviso('lugar_cambiado', viejo.dedupeKey), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('lugar_cambiado', bueno.dedupeKey), NOW)).toEqual(at('2026-11-23', '18:00'));
    // Ella misma cambió de lugar antes de que saliera: ya no sale ninguno.
    await db.update(booking).set({ reformerId: studio.reformers[0].id }).where(eq(booking.id, bookingId));
    expect(await deliverableUntil(db, aviso('lugar_cambiado', bueno.dedupeKey), NOW)).toBeNull();
    // Una clave sin reformer (no la arma nadie) no sale.
    expect(await deliverableUntil(db, aviso('lugar_cambiado', `lugar:${bookingId}:${mismaHora.getTime()}`), NOW)).toBeNull();
  });
});

describe('los demás', () => {
  it('sirven 24 horas desde que entraron a la bandeja', async () => {
    const created = at('2026-11-22', '12:00');
    expect(await deliverableUntil(db, aviso('paquete_vence', 'vence:x:2026-11-28', created), NOW)).toEqual(new Date(created.getTime() + MAX_AGE_MS));
    expect(await deliverableUntil(db, aviso('pausa_aceptada', 'pausa:x', created), at('2026-11-23', '12:00'))).toBeNull();
  });

  it('los de la compra (spec 3b §6.7, T7b), también: 24 horas, aunque la compra ya no esté en pie', async () => {
    const created = at('2026-11-22', '12:00');
    for (const kind of ['compra_lista', 'compra_sin_lugar', 'compra_sin_entregar']) {
      expect(await deliverableUntil(db, aviso(kind, 'compra:00000000-0000-4000-8000-000000000000', created), NOW)).toEqual(new Date(created.getTime() + MAX_AGE_MS));
      expect(await deliverableUntil(db, aviso(kind, 'compra:00000000-0000-4000-8000-000000000000', created), at('2026-11-23', '12:00'))).toBeNull();
    }
  });

  it('una clave sin la reserva o la fila que nombra ya no sirve', async () => {
    expect(await deliverableUntil(db, aviso('recordatorio', 'recordatorio:no-es-un-id'), NOW)).toBeNull();
    expect(await deliverableUntil(db, aviso('lugar_liberado', 'liberado:00000000-0000-4000-8000-000000000000'), NOW)).toBeNull();
  });
});
