import { randomUUID } from 'node:crypto';
import { eq, isNull } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, pushSubscription, student, studentNotification, studentSession, waitlistEntry } from '@/db/schema';
import { savePushDevice } from '@/lib/avisos/aparatos';
import { VERSION_DATOS } from '@/lib/avisos/datos';
import { CLAIM_STALE_MS, RUN_BUDGET_MS, deliverPending, type DeliveryDeps } from '@/lib/avisos/entrega';
import { savePrefs } from '@/lib/avisos/preferencias';
import type { PushSender } from '@/lib/avisos/push';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { claseDelAviso, classLabel, notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { AlreadySentError, resendDriver, type EmailMessage } from '@/lib/email/drivers';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

vi.mock('server-only', () => ({}));

/** Para simular que la base se cae al leer los aparatos (a la mitad de un aviso). */
const baseCaida = vi.hoisted(() => ({ on: false }));
vi.mock('@/lib/avisos/aparatos', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/avisos/aparatos')>();
  return {
    ...real,
    devicesFor: async (...args: Parameters<typeof real.devicesFor>) => {
      if (baseCaida.on) throw new Error('se cayó la base');
      return real.devicesFor(...args);
    },
  };
});

let db: Db;
let studio: Studio;
let sofia: string;
let emails: EmailMessage[];
let pushes: { endpoint: string; payload: Record<string, unknown>; ttl: number; urgency: string }[];
let pushResult: Awaited<ReturnType<PushSender>>;
const BOOKED = at('2026-11-23', '09:00');
const NOON = at('2026-11-23', '12:00');
/** Pasados los 10 minutos: otra vuelta ya puede retomar lo que quedó tomado. */
const LATER = new Date(NOON.getTime() + CLAIM_STALE_MS + 1000);

const deps = (over: Partial<DeliveryDeps> = {}): DeliveryDeps => ({
  sendEmail: async (m) => {
    emails.push(m);
  },
  push: async (to, msg) => {
    pushes.push({ endpoint: to.endpoint, payload: JSON.parse(msg.payload), ttl: msg.ttl, urgency: msg.urgency });
    return pushResult;
  },
  origin: 'https://reservas.lumapilates.mx',
  assetsBase: 'https://app.lumapilates.mx/correo',
  // El reloj de la vuelta, quieto: la vigencia y el tiempo de vida del push se cuentan con la hora de la vuelta más lo
  // que lleva, y así los milisegundos de la prueba no le quitan un segundo al push.
  clock: () => 0,
  ...over,
});

const row = async (id: string) => (await db.select().from(studentNotification).where(eq(studentNotification.id, id)))[0];
const byKind = async (kind: string) => (await db.select().from(studentNotification).where(eq(studentNotification.kind, kind)))[0];
const classRow = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0];

async function withDevice(studentId: string, endpoint = 'https://fcm.googleapis.com/fcm/send/abc') {
  const sid = randomUUID();
  await db.insert(studentSession).values({ id: sid, token: randomUUID(), userId: studentId, expiresAt: at('2026-12-31', '00:00') });
  await savePushDevice(db, { studentId, sessionId: sid, raw: { endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }, userAgent: '', now: BOOKED });
}

/**
 * La reserva ya salió (R23: ahora también va al celular): las pruebas que miran solo al recordatorio la dejan entregada
 * para que no se mezcle con sus envíos.
 */
const reservaYaSalio = () =>
  db.update(studentNotification).set({ deliveredAt: BOOKED, emailResult: 'no_aplica', pushResult: 'enviado' }).where(eq(studentNotification.kind, 'reserva_hecha'));

/** Reserva la clase de hoy a las 6 PM por el estudio (deja «Reserva confirmada»: los de ella ya no dejan, G4) y le pone su recordatorio. */
async function reservaConRecordatorio() {
  const cls = await makeClass(db, studio, '2026-11-23', '18:00');
  const { bookingId, reformerNumber } = await book(db, SISTEMA, { studentId: sofia, classId: cls }, BOOKED);
  await notifyStudent(db, sofia, notices.recordatorio(bookingId, await classLabel(db, await classRow(cls)), reformerNumber, '2026-11-23', '2026-11-23'));
  return { cls, bookingId };
}

/**
 * Un aviso que sale por correo aunque le llegue al celular: «El estudio canceló tu reserva» de una reserva de hoy, a la
 * hora que se pida (`vigencia.ts` busca la reserva y la clase). Hasta la crítica del panel (F8) estas pruebas usaban
 * «No se pudo pausar», que desde entonces ya no va por correo. Cada llamada, a otra hora: una clase por hora. Reserva
 * ella misma: así no deja «Reserva confirmada» en la bandeja (G4), que contaría en lo pendiente y en lo no leído.
 */
async function avisoPorCorreo(quien = sofia, hora = '15:00') {
  const cls = await makeClass(db, studio, '2026-11-23', hora);
  if (quien !== sofia) await grantPackage(db, SISTEMA, { studentId: quien, typeKey: '12' }, BOOKED);
  const { bookingId } = await book(db, alumna(quien), { studentId: quien, classId: cls }, BOOKED);
  await notifyStudent(db, quien, notices.reservaCancelada(bookingId, await classLabel(db, await classRow(cls)), 'a_tiempo', false, false));
  return bookingId;
}

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, BOOKED);
  emails = [];
  pushes = [];
  pushResult = 'ok';
  baseCaida.on = false;
});

describe('por correo y por la app, según la tabla (lectura 18)', () => {
  it('la reserva hecha sale al celular (R23), sin correo', async () => {
    await withDevice(sofia);
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    const n = await byKind('reserva_hecha');
    expect(n).toMatchObject({ emailResult: 'no_aplica', pushResult: 'enviado', deliveredAt: NOON });
    expect(pushes.map((p) => p.payload.title)).toContain('Reserva confirmada');
    expect(emails.map((e) => e.subject)).not.toContain('Reserva confirmada');
  });

  it('una meta ya guardada como «no aplica» (de antes de R23) no vuelve a salir', async () => {
    await withDevice(sofia);
    await db.insert(studentNotification).values({
      studentId: sofia, kind: 'meta', title: 'Llegaste a 10 clases', href: '/mis-clases', dedupeKey: 'meta:10', createdAt: at('2026-11-23', '11:59'),
      deliveredAt: at('2026-11-23', '11:59'), emailResult: 'no_aplica', pushResult: 'no_aplica',
    });
    await deliverPending(db, NOON, deps());
    expect(pushes).toHaveLength(0);
    expect(await byKind('meta')).toMatchObject({ pushResult: 'no_aplica' });
  });

  it('sin entregar y de hace más de 24 horas (el hueco de antes de R23): queda vencido, no sale tarde', async () => {
    await withDevice(sofia);
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'meta', title: 'Llegaste a 10 clases', href: '/mis-clases', dedupeKey: 'meta:10', createdAt: at('2026-11-22', '11:00') });
    await deliverPending(db, NOON, deps());
    expect(pushes).toHaveLength(0);
    expect(await byKind('meta')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'vencido' });
  });

  it('«Reserva confirmada» de una reserva que ya canceló no sale', async () => {
    await withDevice(sofia);
    const { bookingId } = await reservaConRecordatorio();
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, bookingId));
    await deliverPending(db, NOON, deps());
    expect(await byKind('reserva_hecha')).toMatchObject({ pushResult: 'vencido' });
  });

  it('sin aparato, el recordatorio no sale por correo y queda sin leer en la campana (2026-12-24)', async () => {
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'sin_aparato', deliveredAt: NOON, readAt: null });
    expect(emails).toHaveLength(0);
  });

  it('un recordatorio que la versión anterior dejó a medias (el push falló, faltaba su correo) se cierra sin correo', async () => {
    await withDevice(sofia);
    await reservaConRecordatorio();
    await reservaYaSalio();
    await db.update(studentNotification).set({ claimedAt: NOON, pushResult: 'fallo' }).where(eq(studentNotification.kind, 'recordatorio'));
    expect(await deliverPending(db, LATER, deps())).toBe(1);
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'fallo', deliveredAt: LATER });
    expect(emails).toHaveLength(0);
    expect(pushes).toHaveLength(0);
  });

  it('un aviso por correo va a su correo y con su botón a Mis clases', async () => {
    await avisoPorCorreo(sofia);
    await deliverPending(db, NOON, deps());
    expect(emails).toHaveLength(1);
    expect(emails[0].to).toBe((await db.select().from(student).where(eq(student.id, sofia)))[0].email);
    expect(emails[0].html).toContain('href="https://reservas.lumapilates.mx/mis-clases"');
  });

  it('el recordatorio sale al celular, sin correo; el push vive hasta la clase', async () => {
    await withDevice(sofia);
    await reservaConRecordatorio();
    await reservaYaSalio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'enviado' });
    expect(emails).toHaveLength(0);
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ ttl: 6 * 3600, urgency: 'normal', payload: { title: 'Tu clase es hoy', href: '/mis-clases' } });
    // Lleva cuántos no ha visto: el de la reserva y el recordatorio.
    expect(pushes[0].payload.unread).toBe(2);
    expect((await db.select().from(pushSubscription))[0].lastSentAt).toEqual(NOON);
  });

  it('«El estudio canceló tu reserva» (como la clase cancelada) sale por correo aunque le llegue al celular', async () => {
    await withDevice(sofia);
    await avisoPorCorreo(sofia);
    await deliverPending(db, NOON, deps());
    expect(await byKind('reserva_cancelada')).toMatchObject({ emailResult: 'enviado', pushResult: 'enviado' });
    expect(emails).toHaveLength(1);
    expect(pushes).toHaveLength(1);
  });

  it('con sus datos, el correo sale con su diseño, y «hoy» se cuenta al mandarlo', async () => {
    const cls = await makeClass(db, studio, '2026-11-24', '08:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    const fila = await classRow(cls);
    const aviso = notices.reservaCancelada(bookingId, await classLabel(db, fila), 'a_tiempo', false, false);
    await notifyStudent(db, sofia, aviso, { datos: { v: VERSION_DATOS, tipo: 'reserva_cancelada', clase: await claseDelAviso(db, fila), version: 'equipo', tarde: false, ilimitado: false, tardeGasta: false } });
    // Se escribió el lunes («mañana») y sale pasada la medianoche: ya es «hoy».
    await deliverPending(db, at('2026-11-24', '00:30'), deps());
    const [correo] = emails;
    expect(correo.subject).toBe('Cancelamos tu reserva de hoy, 8:00 AM');
    expect(correo.html).toContain('Martes 24 de noviembre');
    expect(correo.html).toContain('href="https://reservas.lumapilates.mx/cuenta/avisos"');
  });

  it('la meta sale al celular (R23)', async () => {
    await withDevice(sofia);
    await notifyStudent(db, sofia, notices.meta(1, 10));
    await deliverPending(db, NOON, deps());
    expect(await byKind('meta')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'enviado' });
    expect(emails).toHaveLength(0);
  });

  it('«Actualizamos el permiso…» y «Cambió cuándo puedes cancelar» (entran sin entregar) salen al celular (R23)', async () => {
    await withDevice(sofia);
    await notifyStudent(db, sofia, notices.textosCambiaron('2026-12-08'));
    await notifyStudent(db, sofia, notices.cancelarCambia(3, 24, null));
    await deliverPending(db, NOON, deps());
    expect(await byKind('textos_cambiaron')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'enviado' });
    expect(await byKind('regla_cambia')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'enviado' });
    expect(pushes).toHaveLength(2);
  });

  it('si después le llegó otro del mismo tipo (otra versión), el viejo de «Actualizamos el permiso…» no sale', async () => {
    await withDevice(sofia);
    const n = notices.textosCambiaron('2026-12-01');
    const m = notices.textosCambiaron('2026-12-08');
    await db.insert(studentNotification).values([
      { studentId: sofia, ...n, createdAt: at('2026-11-23', '10:00') },
      { studentId: sofia, ...m, createdAt: at('2026-11-23', '11:00') },
    ]);
    await deliverPending(db, NOON, deps());
    const filas = await db.select().from(studentNotification).where(eq(studentNotification.kind, 'textos_cambiaron'));
    expect(Object.fromEntries(filas.map((f) => [f.dedupeKey, f.pushResult]))).toEqual({ 'textos:permisoSalud:2026-12-01': 'vencido', 'textos:permisoSalud:2026-12-08': 'enviado' });
  });

  it('un envío a todas no se forma delante de los urgentes: «Se liberó tu lugar» sale en la primera vuelta, antes que los 60 cambios de regla, y los masivos terminan de salir', async () => {
    await withDevice(sofia);
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const [fila] = await db.insert(waitlistEntry).values({ studentId: sofia, classId: cls, status: 'ofrecida', offeredAt: at('2026-11-23', '11:59'), offerExpiresAt: at('2026-11-23', '13:00') }).returning({ id: waitlistEntry.id });
    for (let i = 0; i < 60; i++) {
      const otra = await makeStudent(db, `Masiva ${i}`);
      await db.insert(studentNotification).values({ studentId: otra, ...notices.cancelarCambia(2, 24, null), createdAt: at('2026-11-23', '11:00') });
    }
    await db.insert(studentNotification).values({
      studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: '/clase/x', dedupeKey: `liberado:${fila.id}`, createdAt: at('2026-11-23', '11:59'),
    });
    expect(await deliverPending(db, NOON, deps())).toBe(50);
    const salio = await db.select().from(studentNotification).where(eq(studentNotification.kind, 'lugar_liberado'));
    expect(salio[0].deliveredAt).not.toBeNull();
    expect(pushes.map((p) => p.payload.title)).toEqual(['Se liberó tu lugar']);
    expect((await db.select().from(studentNotification).where(isNull(studentNotification.deliveredAt))).length).toBe(11);
    expect(await deliverPending(db, NOON, deps())).toBe(11);
    expect((await db.select().from(studentNotification).where(isNull(studentNotification.deliveredAt))).length).toBe(0);
  });

  it('con los dos a la vez para la misma alumna, el urgente sale primero aunque el masivo sea más viejo', async () => {
    await withDevice(sofia);
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    const [fila] = await db.insert(waitlistEntry).values({ studentId: sofia, classId: cls, status: 'ofrecida', offeredAt: at('2026-11-23', '11:59'), offerExpiresAt: at('2026-11-23', '13:00') }).returning({ id: waitlistEntry.id });
    await db.insert(studentNotification).values([
      { studentId: sofia, ...notices.cancelarCambia(2, 24, null), createdAt: at('2026-11-23', '10:00') },
      { studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: '/clase/x', dedupeKey: `liberado:${fila.id}`, createdAt: at('2026-11-23', '11:59') },
    ]);
    await deliverPending(db, NOON, deps());
    expect(pushes.map((p) => p.payload.title)).toEqual(['Se liberó tu lugar', 'Cambió cuándo puedes cancelar sin costo']);
  });

  it('dos cambios de la regla seguidos: el primero queda vencido y sale el segundo', async () => {
    await withDevice(sofia);
    await db.insert(studentNotification).values([
      { studentId: sofia, ...notices.cancelarCambia(2, 24, null), createdAt: at('2026-11-23', '10:00') },
      { studentId: sofia, ...notices.cancelarCambia(3, 12, null), createdAt: at('2026-11-23', '11:00') },
    ]);
    await deliverPending(db, NOON, deps());
    const filas = await db.select().from(studentNotification).where(eq(studentNotification.kind, 'regla_cambia'));
    expect(filas.map((f) => [f.dedupeKey, f.pushResult]).sort()).toEqual([['regla:cancelarHoras:2', 'vencido'], ['regla:cancelarHoras:3', 'enviado']]);
  });

  it('los interruptores de la alumna siguen valiendo: con «En la app» apagado, la meta queda apagada', async () => {
    await withDevice(sofia);
    await savePrefs(db, sofia, { app: false }, BOOKED);
    await notifyStudent(db, sofia, notices.meta(1, 10));
    await deliverPending(db, NOON, deps());
    expect(await byKind('meta')).toMatchObject({ pushResult: 'apagado' });
    expect(pushes).toHaveLength(0);
  });
});

describe('sin horas de silencio (lectura 3)', () => {
  it('el recordatorio de la clase de 8:00 sale cuando toca, aunque sea de madrugada', async () => {
    await withDevice(sofia);
    const cls = await makeClass(db, studio, '2026-11-24', '08:00');
    const { bookingId, reformerNumber } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-23', '22:50'));
    await notifyStudent(db, sofia, notices.recordatorio(bookingId, await classLabel(db, await classRow(cls)), reformerNumber, '2026-11-24', '2026-11-23'));
    await deliverPending(db, at('2026-11-24', '05:00'), deps());
    expect(await byKind('recordatorio')).toMatchObject({ pushResult: 'enviado', deliveredAt: at('2026-11-24', '05:00') });
  });
});

describe('los interruptores', () => {
  it('con el correo apagado no sale ningún correo de avisos', async () => {
    await savePrefs(db, sofia, { email: false }, BOOKED);
    await avisoPorCorreo(sofia);
    await deliverPending(db, NOON, deps());
    expect(emails).toHaveLength(0);
    expect(await byKind('reserva_cancelada')).toMatchObject({ emailResult: 'apagado', pushResult: 'sin_aparato' });
  });

  it('con «En la app» apagado, el recordatorio no sale, tampoco por correo', async () => {
    await withDevice(sofia);
    await savePrefs(db, sofia, { app: false }, BOOKED);
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'apagado', readAt: null });
    expect(pushes).toHaveLength(0);
    expect(emails).toHaveLength(0);
  });

  it('con el recordatorio apagado no sale por ningún lado, pero sí queda en la campana', async () => {
    await withDevice(sofia);
    await savePrefs(db, sofia, { recordatorio: false }, BOOKED);
    await reservaConRecordatorio();
    await reservaYaSalio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'apagado', readAt: null });
    expect(pushes).toHaveLength(0);
  });
});

describe('los aparatos', () => {
  it('sin aparato: sin_aparato; sin llaves en el servidor, igual', async () => {
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect((await byKind('recordatorio')).pushResult).toBe('sin_aparato');
    await avisoPorCorreo(sofia);
    await withDevice(sofia);
    await deliverPending(db, NOON, deps({ push: null }));
    expect((await byKind('reserva_cancelada')).pushResult).toBe('sin_aparato');
  });

  it('el que ya no existe se da de baja', async () => {
    await withDevice(sofia);
    pushResult = 'gone';
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect((await byKind('recordatorio')).pushResult).toBe('sin_aparato');
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
  });

  it('si el push del recordatorio falla, no sale por correo', async () => {
    await withDevice(sofia);
    pushResult = 'error';
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'fallo' });
    expect(emails).toHaveLength(0);
  });

  it('se manda a cada aparato con sesión vigente', async () => {
    await withDevice(sofia, 'https://fcm.googleapis.com/fcm/send/uno');
    await withDevice(sofia, 'https://web.push.apple.com/dos');
    await reservaConRecordatorio();
    await reservaYaSalio();
    await deliverPending(db, NOON, deps());
    expect(pushes.map((p) => p.endpoint).sort()).toEqual(['https://fcm.googleapis.com/fcm/send/uno', 'https://web.push.apple.com/dos']);
  });

  it('a los aparatos se les manda a la vez, no uno tras otro', async () => {
    await withDevice(sofia, 'https://fcm.googleapis.com/fcm/send/uno');
    await withDevice(sofia, 'https://web.push.apple.com/dos');
    await reservaConRecordatorio();
    let active = 0;
    let most = 0;
    const lento = deps({
      push: async (to) => {
        most = Math.max(most, ++active);
        await new Promise((r) => setTimeout(r, 20));
        active--;
        return to.endpoint.endsWith('/uno') ? 'gone' : 'ok';
      },
    });
    await deliverPending(db, NOON, lento);
    expect(most).toBe(2);
    // Lo de cada aparato se anota igual: el que ya no existe se da de baja y el otro guarda cuándo se le mandó.
    expect(await db.select({ endpoint: pushSubscription.endpoint, lastSentAt: pushSubscription.lastSentAt }).from(pushSubscription)).toEqual([
      { endpoint: 'https://web.push.apple.com/dos', lastSentAt: NOON },
    ]);
    expect((await byKind('recordatorio')).pushResult).toBe('enviado');
  });

  it('con la sesión vencida (sin borrar), ese aparato no recibe y sale el correo', async () => {
    const sid = randomUUID();
    await db.insert(studentSession).values({ id: sid, token: randomUUID(), userId: sofia, expiresAt: at('2026-11-23', '11:00') });
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }, userAgent: '', now: BOOKED });
    await avisoPorCorreo(sofia);
    await deliverPending(db, NOON, deps());
    expect(pushes).toHaveLength(0);
    expect(await byKind('reserva_cancelada')).toMatchObject({ pushResult: 'sin_aparato', emailResult: 'enviado' });
  });

  it('al cerrar sesión, ese aparato ya no recibe nada (lectura 5)', async () => {
    await withDevice(sofia);
    // Cerrar sesión borra la sesión; el aparato se va con ella (borrado en cascada).
    await db.delete(studentSession).where(eq(studentSession.userId, sofia));
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect((await byKind('recordatorio')).pushResult).toBe('sin_aparato');
    expect(pushes).toHaveLength(0);
  });

  it('si mandar a un aparato truena, los demás reciben el aviso y la vuelta sigue', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await withDevice(sofia, 'https://fcm.googleapis.com/fcm/send/uno');
    await withDevice(sofia, 'https://web.push.apple.com/dos');
    await reservaConRecordatorio();
    await reservaYaSalio();
    const conUnoMalo = deps({
      push: async (to, msg) => {
        if (to.endpoint.endsWith('/uno')) throw new Error(`llave mala para ${to.endpoint}`);
        pushes.push({ endpoint: to.endpoint, payload: JSON.parse(msg.payload), ttl: msg.ttl, urgency: msg.urgency });
        return 'ok';
      },
    });
    expect(await deliverPending(db, NOON, conUnoMalo)).toBe(1);
    expect(pushes.map((p) => p.endpoint)).toEqual(['https://web.push.apple.com/dos']);
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'enviado', deliveredAt: NOON });
    expect(log.mock.calls.flat().join(' ')).not.toContain('/send/uno');
    log.mockRestore();
  });

  it('si el único aparato truena, queda fallo y el correo que toca sale en la misma vuelta', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await withDevice(sofia);
    await avisoPorCorreo(sofia);
    await deliverPending(db, NOON, deps({ push: async () => { throw new Error('la red se cayó'); } }));
    expect(await byKind('reserva_cancelada')).toMatchObject({ emailResult: 'enviado', pushResult: 'fallo', deliveredAt: NOON });
    log.mockRestore();
  });

  it('un aviso de Ana nunca llega al aparato de Sofía', async () => {
    await withDevice(sofia);
    const ana = await makeStudent(db, 'Ana');
    await avisoPorCorreo(ana);
    await deliverPending(db, NOON, deps());
    expect((await byKind('reserva_cancelada')).pushResult).toBe('sin_aparato');
    expect(pushes).toHaveLength(0);
  });
});

describe('lo que ya no sirve (lectura 4)', () => {
  it('si canceló, el recordatorio no sale', async () => {
    const { bookingId } = await reservaConRecordatorio();
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId }, at('2026-11-23', '10:00'));
    await deliverPending(db, NOON, deps());
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'vencido' });
    expect(emails).toHaveLength(0);
  });

  it('un aviso de más de 24 horas queda vencido y no sale', async () => {
    await withDevice(sofia);
    // Directo a la base: notifyStudent toma la hora de la base, y aquí hace falta una vieja.
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'pausa_no_aceptada', title: 'No se pudo pausar tu paquete', href: '/mis-clases', dedupeKey: 'pausa:viejo', createdAt: at('2026-11-22', '11:00') });
    await deliverPending(db, NOON, deps());
    expect(await byKind('pausa_no_aceptada')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'vencido' });
    expect(emails).toHaveLength(0);
    expect(pushes).toHaveLength(0);
  });

  it('«Se liberó tu lugar» que ya tomó queda vencido', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, BOOKED);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    await db.update(waitlistEntry).set({ status: 'aceptada' }).where(eq(waitlistEntry.id, entryId));
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: `/clase/${cls}`, dedupeKey: `liberado:${entryId}` });
    await withDevice(sofia);
    await deliverPending(db, NOON, deps());
    expect(await byKind('lugar_liberado')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'vencido' });
    expect(pushes).toHaveLength(0);
  });

  it('«Se liberó tu lugar» con la oferta vigente sí sale al celular, sin correo', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, BOOKED);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    await db.update(waitlistEntry).set({ status: 'ofrecida', offerExpiresAt: at('2026-11-23', '12:30') }).where(eq(waitlistEntry.id, entryId));
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: `/clase/${cls}`, dedupeKey: `liberado:${entryId}` });
    await withDevice(sofia);
    await deliverPending(db, NOON, deps());
    expect(await byKind('lugar_liberado')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'enviado' });
    expect(pushes[0]).toMatchObject({ ttl: 30 * 60, urgency: 'high' });
  });

  /**
   * Un correo de antes en la fila («El estudio canceló tu reserva»; hasta la crítica del panel, F8, era la pausa) y «Se
   * liberó tu lugar» con la oferta hasta `vence`.
   */
  async function correoYOferta(vence: Date) {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, BOOKED);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    await db.update(waitlistEntry).set({ status: 'ofrecida', offerExpiresAt: vence }).where(eq(waitlistEntry.id, entryId));
    await avisoPorCorreo(sofia);
    // notifyStudent toma la hora de la base, y aquí el correo va antes que la oferta.
    await db.update(studentNotification).set({ createdAt: at('2026-11-23', '11:00') }).where(eq(studentNotification.kind, 'reserva_cancelada'));
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: `/clase/${cls}`, dedupeKey: `liberado:${entryId}`, createdAt: at('2026-11-23', '11:01') });
    await withDevice(sofia);
  }

  it('en una vuelta lenta, la vigencia y el tiempo de vida del push se cuentan con la hora en que sale, no con la de arranque', async () => {
    await correoYOferta(at('2026-11-23', '12:30'));
    let t = 0;
    // La vuelta empieza a las 12:00 y el correo de antes tarda 20 minutos: el push sale a las 12:20. (Con más
    // presupuesto que los 4 minutos, para que la vuelta no suelte el segundo.)
    const lenta = deps({
      budgetMs: 60 * 60_000,
      clock: () => t,
      sendEmail: async (m) => {
        emails.push(m);
        t += 20 * 60_000;
      },
    });
    await deliverPending(db, NOON, lenta);
    expect(pushes.map((p) => [p.payload.title, p.ttl])).toEqual([
      ['El estudio canceló tu reserva', expect.any(Number)],
      ['Se liberó tu lugar', 10 * 60],
    ]);
    // La toma y la entrega se siguen anotando con la hora de la vuelta.
    expect(await byKind('lugar_liberado')).toMatchObject({ pushResult: 'enviado', deliveredAt: NOON, claimedAt: NOON });
  });

  it('si el push tarda y falla, y mientras vence la oferta, queda vencida (sin correo: «Se liberó tu lugar» ya no va por correo)', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, BOOKED);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    await db.update(waitlistEntry).set({ status: 'ofrecida', offerExpiresAt: at('2026-11-23', '12:01') }).where(eq(waitlistEntry.id, entryId));
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: `/clase/${cls}`, dedupeKey: `liberado:${entryId}` });
    await withDevice(sofia);
    let t = 0;
    // A las 12:00 todavía sirve; el push tarda 2 minutos y falla: a las 12:02 la oferta ya venció.
    const lenta = deps({
      clock: () => t,
      push: async (to, msg) => {
        pushes.push({ endpoint: to.endpoint, payload: JSON.parse(msg.payload), ttl: msg.ttl, urgency: msg.urgency });
        t += 2 * 60_000;
        return 'error';
      },
    });
    await deliverPending(db, NOON, lenta);
    expect(pushes).toHaveLength(1);
    expect(await byKind('lugar_liberado')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'fallo' });
    expect(emails).toHaveLength(0);
  });

  it('si mientras salía el push el estudio canceló la clase, el correo de «Tu clase cambió de hora» ya no sale', async () => {
    await withDevice(sofia);
    const { cls, bookingId } = await reservaConRecordatorio();
    await reservaYaSalio();
    await db.delete(studentNotification).where(eq(studentNotification.kind, 'recordatorio'));
    await db.update(classSession).set({ movedAt: BOOKED }).where(eq(classSession.id, cls));
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'clase_movida', title: 'Tu clase cambió de hora', href: '/mis-clases', dedupeKey: `movida:${bookingId}:${BOOKED.getTime()}` });
    const lenta = deps({
      push: async (to, msg) => {
        pushes.push({ endpoint: to.endpoint, payload: JSON.parse(msg.payload), ttl: msg.ttl, urgency: msg.urgency });
        // Mientras el push sale (y falla), el estudio cancela la clase: la hora no cambió, el estado sí.
        await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
        return 'error';
      },
    });
    await deliverPending(db, NOON, lenta);
    expect(await byKind('clase_movida')).toMatchObject({ emailResult: 'vencido', pushResult: 'fallo' });
    expect(emails).toHaveLength(0);
  });

  it('«Se acabó el tiempo» sin aparato: nunca por correo, queda en la campana', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, BOOKED);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'tiempo_acabado', title: 'Se acabó el tiempo', href: `/clase/${cls}`, dedupeKey: `tiempo:${entryId}` });
    await deliverPending(db, NOON, deps());
    expect(emails).toHaveLength(0);
    expect(await byKind('tiempo_acabado')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'sin_aparato' });
  });
});

describe('lo que no se repite (lectura 15)', () => {
  it('una segunda vuelta no repite nada', async () => {
    await reservaConRecordatorio();
    await avisoPorCorreo(sofia);
    expect(await deliverPending(db, NOON, deps())).toBe(3);
    expect(await deliverPending(db, NOON, deps())).toBe(0);
    // Solo «El estudio canceló tu reserva» va por correo; la reserva y el recordatorio quedan en la campana.
    expect(emails).toHaveLength(1);
  });

  it('un aviso tomado por otra vuelta no se toca hasta 10 minutos después', async () => {
    await avisoPorCorreo(sofia);
    const n = await byKind('reserva_cancelada');
    await db.update(studentNotification).set({ claimedAt: NOON }).where(eq(studentNotification.id, n.id));
    expect(await deliverPending(db, new Date(NOON.getTime() + CLAIM_STALE_MS - 1000), deps())).toBe(0);
    expect(await deliverPending(db, new Date(NOON.getTime() + CLAIM_STALE_MS + 1000), deps())).toBe(1);
  });

  it('si algo truena a la mitad, la vuelta de 10 minutos después lo manda completo, una sola vez', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await withDevice(sofia);
    await avisoPorCorreo(sofia);
    // La base se cae al leer los aparatos: no salió nada.
    baseCaida.on = true;
    await deliverPending(db, NOON, deps());
    expect(await byKind('reserva_cancelada')).toMatchObject({ emailResult: null, pushResult: null, deliveredAt: null });
    baseCaida.on = false;
    await deliverPending(db, LATER, deps());
    expect(await byKind('reserva_cancelada')).toMatchObject({ emailResult: 'enviado', pushResult: 'enviado', deliveredAt: LATER });
    expect(emails).toHaveLength(1);
    expect(pushes).toHaveLength(1);
    log.mockRestore();
  });

  it('al retomar un aviso que quedó a medias, lo que ya salió no sale otra vez', async () => {
    await withDevice(sofia);
    await avisoPorCorreo(sofia);
    await reservaConRecordatorio();
    // Así los dejó una vuelta que se cayó: el push ya había salido.
    await db.update(studentNotification).set({ claimedAt: NOON, pushResult: 'enviado' });
    await deliverPending(db, LATER, deps());
    expect(pushes).toHaveLength(0);
    // «El estudio canceló tu reserva» va siempre por correo; el recordatorio, nunca.
    expect(await byKind('reserva_cancelada')).toMatchObject({ emailResult: 'enviado', pushResult: 'enviado' });
    expect(await byKind('recordatorio')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'enviado' });
    expect(emails.map((e) => e.subject)).toEqual(['El estudio canceló tu reserva']);
  });

  it('una vuelta lenta para a los 4 minutos y suelta lo que no tocó', async () => {
    for (const hora of ['13:00', '14:00', '15:00']) await avisoPorCorreo(sofia, hora);
    // El reloj de verdad de la vuelta: cada correo «tarda» los 4 minutos completos.
    let t = 0;
    const lenta = deps({
      clock: () => t,
      sendEmail: async (m) => {
        emails.push(m);
        t += RUN_BUDGET_MS;
      },
    });
    expect(await deliverPending(db, NOON, lenta)).toBe(1);
    const rows = await db.select().from(studentNotification);
    expect(rows.filter((r) => r.deliveredAt)).toHaveLength(1);
    expect(rows.filter((r) => !r.deliveredAt).every((r) => r.claimedAt === null)).toBe(true);
    // La siguiente vuelta los toma en seguida, sin esperar los 10 minutos.
    expect(await deliverPending(db, NOON, deps())).toBe(2);
    expect(emails).toHaveLength(3);
  });

  it('si otra vuelta ya lo retomó, la vieja no pisa lo que anota la nueva', async () => {
    await avisoPorCorreo(sofia);
    // Mientras esta vuelta manda el correo, otra retoma el aviso.
    const retomada = deps({
      sendEmail: async (m) => {
        emails.push(m);
        await db.update(studentNotification).set({ claimedAt: LATER });
      },
    });
    expect(await deliverPending(db, NOON, retomada)).toBe(0);
    // El push (sin aparato) se anotó antes de que la otra lo retomara; lo demás ya no.
    expect(await byKind('reserva_cancelada')).toMatchObject({ claimedAt: LATER, deliveredAt: null, emailResult: null, pushResult: 'sin_aparato' });
  });

  it('el correo de un aviso lleva una llave fija por aviso y canal: si una vuelta lo retoma y lo manda otra vez, Resend no lo repite', async () => {
    await avisoPorCorreo(sofia);
    const id = (await byKind('reserva_cancelada')).id;
    await db.update(studentNotification).set({ claimedAt: NOON }).where(eq(studentNotification.id, id));
    // La primera vuelta mandó el correo y se cayó antes de anotarlo; la de 10 minutos después lo vuelve a mandar.
    await deliverPending(db, LATER, deps());
    expect(emails[0]?.idempotencyKey).toBe(`aviso-${id}-correo`);
  });

  it('si Resend dice que esa llave ya se usó con otro cuerpo (el correo ya salió una vez), queda enviado', async () => {
    await avisoPorCorreo(sofia);
    await deliverPending(db, NOON, deps({ sendEmail: async () => { throw new AlreadySentError(); } }));
    expect((await byKind('reserva_cancelada')).emailResult).toBe('enviado');
  });

  it('la vuelta vieja que perdió la toma mientras mandaba el push ya no manda el correo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await withDevice(sofia);
    await avisoPorCorreo(sofia);
    // El push de esta vuelta tarda tanto que otra, 10 minutos después, retoma el aviso y lo termina.
    let nueva = 0;
    const lenta = deps({
      push: async (to, msg) => {
        pushes.push({ endpoint: to.endpoint, payload: JSON.parse(msg.payload), ttl: msg.ttl, urgency: msg.urgency });
        nueva = await deliverPending(db, LATER, deps());
        return 'ok';
      },
    });
    expect(await deliverPending(db, NOON, lenta)).toBe(0);
    expect(nueva).toBe(1);
    expect(emails).toHaveLength(1);
    expect(await byKind('reserva_cancelada')).toMatchObject({ claimedAt: LATER, deliveredAt: LATER, emailResult: 'enviado', pushResult: 'enviado' });
    // Perder la toma no es un error de la vuelta.
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

describe('lo demás', () => {
  it('a una cuenta desactivada no se le manda nada', async () => {
    await reservaConRecordatorio();
    await avisoPorCorreo(sofia);
    await db.update(student).set({ active: false }).where(eq(student.id, sofia));
    await deliverPending(db, NOON, deps());
    expect(emails).toHaveLength(0);
    expect(await byKind('reserva_cancelada')).toMatchObject({ emailResult: 'apagado', pushResult: 'apagado' });
  });

  it('si el correo falla queda como fallo y no se reintenta; al registro no va su correo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await avisoPorCorreo(sofia);
    const email = (await db.select().from(student).where(eq(student.id, sofia)))[0].email;
    await deliverPending(db, NOON, deps({ sendEmail: async () => { throw new Error(`Resend no aceptó ${email}`); } }));
    expect((await byKind('reserva_cancelada')).emailResult).toBe('fallo');
    expect(log.mock.calls.flat().join(' ')).not.toContain(email);
    log.mockRestore();
  });

  it('un correo que se queda colgado (Resend sin responder) se corta a su tiempo límite y queda fallo, no enviado', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await avisoPorCorreo(sofia);
    const colgado = (async (_url: string, init: RequestInit) =>
      new Promise<Response>((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)))) as unknown as typeof fetch;
    const resend = resendDriver('re_prueba', 'LÜMA <hola@lumapilates.mx>', colgado, 20);
    await deliverPending(db, NOON, deps({ sendEmail: (m) => resend.send(m) }));
    expect((await byKind('reserva_cancelada')).emailResult).toBe('fallo');
    log.mockRestore();
  });

  it.each(['//otro.example/x', '/\\otro.example/x', 'https://otro.example/x', 'mis-clases'])(
    'un enlace que no es de la app (%s) no sale: el correo y el push llevan al inicio de la app',
    async (href) => {
      await withDevice(sofia);
      // «El estudio canceló tu reserva» (sale por correo), con el enlace raro.
      await avisoPorCorreo(sofia);
      await db.update(studentNotification).set({ href }).where(eq(studentNotification.kind, 'reserva_cancelada'));
      await deliverPending(db, NOON, deps());
      expect(emails).toHaveLength(1);
      expect(emails[0].html).not.toContain('otro.example');
      expect(emails[0].html).toContain('href="https://reservas.lumapilates.mx/"');
      expect(pushes[0].payload.href).toBe('/');
    },
  );

  it('con la dirección de la app mal puesta, el push sale y el correo queda como fallo, sin trabar el aviso', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await withDevice(sofia);
    await avisoPorCorreo(sofia);
    expect(await deliverPending(db, NOON, deps({ origin: 'no es una dirección' }))).toBe(1);
    expect(pushes[0].payload.href).toBe('/mis-clases');
    expect(emails).toHaveLength(0);
    expect(await byKind('reserva_cancelada')).toMatchObject({ emailResult: 'fallo', pushResult: 'enviado', deliveredAt: NOON });
    log.mockRestore();
  });

  it('el aviso queda leído o no como estaba: mandar no lo marca', async () => {
    await reservaConRecordatorio();
    await deliverPending(db, NOON, deps());
    expect((await row((await byKind('reserva_hecha')).id)).readAt).toBeNull();
  });
});
