import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, student, studentNotification, studentRateLimit, studentSession, systemState } from '@/db/schema';
import { insertMember } from '@/lib/accounts/service';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { createAuth } from '@/lib/auth';
import { savePushDevice } from '@/lib/avisos/aparatos';
import { CLAIM_STALE_MS, deliverPending, type DeliveryDeps } from '@/lib/avisos/entrega';
import type { PushSender } from '@/lib/avisos/push';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { moveClass } from '@/lib/booking/class-move';
import { classLabel, notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { reabrir } from '@/lib/booking/reabrir';
import { mandarAcceso } from '@/lib/email/acceso';
import { anotarRespuesta, correosDeHoy, esperaPorCupo, salidaDeCorreo } from '@/lib/email/cupo';
import { resendDriver, type EmailMessage, type Respuesta } from '@/lib/email/drivers';
import { ResendError } from '@/lib/email/fallas';
import { estadoDe } from '@/lib/equipo/entrega';
import { syncCatalog } from '@/lib/permissions/service';
import { CODIGOS, ENLACES, apartarCodigoDeHoy, topeDeCodigo } from '@/lib/topes-correo';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * Casos de Fable para los correos (2026-12-24): el día de la apertura y una tarde mala. Cada prueba dice qué se cuida.
 * Las que hoy no pasan se quedan: son lo que falta.
 */

vi.mock('server-only', () => ({}));

const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; text: string; idempotencyKey?: string }) => { void msg; }));
/** Con `on`, sale por el camino de verdad (el proveedor, con `fetch` de prueba). */
const deVerdad = vi.hoisted(() => ({ on: false }));
vi.mock('@/lib/email', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/email')>();
  return { sendEmail: (msg: EmailMessage) => (deVerdad.on ? real.sendEmail(msg) : emailSpy(msg)) };
});
/** Para que una petición se quede un momento antes de mandar su correo (la base tardó). */
const pie = vi.hoisted(() => ({ espera: null as Promise<void> | null }));
vi.mock('@/lib/email/footer', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/email/footer')>();
  return {
    ...real,
    loadEmailFooter: async (...args: Parameters<typeof real.loadEmailFooter>) => {
      const e = pie.espera;
      pie.espera = null;
      if (e) await e;
      return real.loadEmailFooter(...args);
    },
  };
});

const BASE = 'http://localhost:3000';
const BASE_ALUMNA = 'http://reservas.localhost:3000';
const CON = 'sofia@prueba.mx';
const MIN = 60_000;
/** 3 PM de Cancún. El día del cupo cambia a las 7 PM (0:00 UTC). */
const TARDE = new Date('2026-11-23T20:00:00Z');
const SIETE = new Date('2026-11-24T00:00:00Z');
const mas = (d: Date, min: number) => new Date(d.getTime() + min * MIN);

const puedePedirCodigo = async (base: Parameters<typeof topeDeCodigo>[0], email: string, now?: Date) => (await topeDeCodigo(base, email, { now })) === null;

let db: Db;
let registro: MockInstance<typeof console.error>;
let n = 0;
beforeEach(async () => {
  vi.stubEnv('ALUMNA_HOST', 'reservas.localhost:3000');
  vi.stubEnv('BETTER_AUTH_URL', BASE);
  db = await createTestDb();
  emailSpy.mockReset();
  emailSpy.mockImplementation(async () => undefined);
  deVerdad.on = false;
  pie.espera = null;
  registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  registro.mockRestore();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  Object.assign(globalThis, { __lumaDb: undefined });
});

/** Cada petición desde otra IP: el límite por IP es aparte. */
const pide = (auth: { handler(r: Request): Promise<Response> }, base: string, ruta: string, body: unknown) => {
  n += 1;
  return auth.handler(
    new Request(`${base}${ruta}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base, 'x-real-ip': `10.7.${Math.floor(n / 250)}.${(n % 250) + 1}` },
      body: JSON.stringify(body),
    }),
  );
};
const anotado = () => registro.mock.calls.flat().map(String).join('\n');
const correosA = (to: string) => emailSpy.mock.calls.filter(([m]) => m.to === to).length;
const salio = (usados: number | null, a = TARDE) => anotarRespuesta(db, { a, usados, falla: null });
const codigoDeHoyLleno = async (...a: Parameters<typeof apartarCodigoDeHoy>) => (await apartarCodigoDeHoy(...a)).lleno;
const nueva = (email: string) => db.insert(student).values({ id: randomUUID(), name: 'Sofía', lastName: '', email, emailVerified: true });

describe('códigos y enlaces', () => {
  let auth: AlumnaAuth;
  beforeEach(async () => {
    // Sin el límite en memoria: aquí se cuidan los de la base.
    auth = createAlumnaAuth(db, { codeLimiter: { allow: () => true } });
    await nueva(CON);
  });
  const codigo = (email: string) => pide(auth, BASE_ALUMNA, `${ALUMNA_AUTH_PATH}/email-otp/send-verification-otp`, { email, type: 'sign-in' });

  it('dos aparatos a la vez: el código que se pidió primero no llega después del nuevo, aunque su envío se haya atrasado', async () => {
    let suelta = () => {};
    pie.espera = new Promise<void>((listo) => { suelta = listo; });
    const primero = codigo(CON);
    await vi.waitFor(() => expect(pie.espera).toBeNull());
    expect((await codigo(CON)).status).toBe(200);
    expect(emailSpy).toHaveBeenCalledTimes(1);
    const nuevo = emailSpy.mock.calls[0][0].text;
    suelta();
    expect((await primero).status).toBe(200);
    // El último correo que le llega trae el código que sí sirve.
    expect(emailSpy.mock.calls.map(([m]) => m.text)).toEqual([nuevo]);
  });

  it('si la base falla antes de mandar el nuevo, el código que ya le llegó sigue sirviendo', async () => {
    await codigo(CON);
    const otp = emailSpy.mock.calls[0][0].text.match(/\b\d{6}\b/)![0];
    const falla = Promise.reject(new Error('la base no contestó'));
    falla.catch(() => undefined); // nace antes de que alguien la espere
    pie.espera = falla;
    expect((await codigo(CON)).status).toBe(200);
    expect(emailSpy).toHaveBeenCalledTimes(1);
    expect((await pide(auth, BASE_ALUMNA, `${ALUMNA_AUTH_PATH}/sign-in/email-otp`, { email: CON, otp })).status).toBe(200);
  });

  it('por el camino de verdad: una caída se reintenta con la misma llave y el mismo cuerpo, y si no sale queda un dato general sin correo ni persona', async () => {
    deVerdad.on = true;
    vi.stubEnv('EMAIL_PROVIDER', 'resend');
    vi.stubEnv('RESEND_API_KEY', 're_de_prueba');
    vi.stubEnv('EMAIL_FROM', 'LÜMA <hola@prueba.mx>');
    Object.assign(globalThis, { __lumaDb: db });
    const pedidos: { llave: string | undefined; cuerpo: string }[] = [];
    let contesta = () => new Response(JSON.stringify({ name: 'internal_server_error', message: `no salió a ${CON}` }), { status: 503 });
    vi.stubGlobal('fetch', async (_url: string, init: { headers: Record<string, string>; body: string }) => {
      pedidos.push({ llave: init.headers['Idempotency-Key'], cuerpo: init.body });
      return contesta();
    });
    const msg: EmailMessage = { to: CON, subject: 'Tu código', text: '123456', html: '<p>123456</p>' };
    await expect(mandarAcceso(db, msg, { dormir: async () => undefined })).rejects.toBeInstanceOf(ResendError);
    expect(pedidos).toHaveLength(4);
    expect(new Set(pedidos.map((p) => p.llave)).size).toBe(1);
    expect(new Set(pedidos.map((p) => p.cuerpo)).size).toBe(1);
    expect(await salidaDeCorreo(db, new Date())).toMatchObject({ sale: false, motivo: 'falla' });

    // Sin cupo no se insiste, y el dato general cambia a ese motivo.
    pedidos.length = 0;
    contesta = () => new Response(JSON.stringify({ name: 'daily_quota_exceeded', message: `para ${CON}` }), { status: 429, headers: { 'x-resend-daily-quota': '100' } });
    await expect(mandarAcceso(db, msg, { dormir: async () => undefined })).rejects.toBeInstanceOf(ResendError);
    expect(pedidos).toHaveLength(1);
    await vi.waitFor(async () => expect(await salidaDeCorreo(db, new Date())).toMatchObject({ sale: false, motivo: 'cupo' }));
    const [fila] = await db.select().from(systemState).where(eq(systemState.key, 'correo.salida'));
    expect(JSON.stringify(fila.value)).not.toMatch(/@|sofia/i);
    expect(anotado()).not.toMatch(/sofia|prueba\.mx/i);
  });

  it('con mayúsculas es el mismo correo: comparte su tope y, con los de sin cuenta llenos, a la alumna le sigue llegando', async () => {
    for (let i = 0; i < CODIGOS.sinCuentaAlDia; i++) await codigoDeHoyLleno(db, 'sign-in', `llena${i}@prueba.mx`);
    const formas = ['Sofia@Prueba.MX', 'SOFIA@PRUEBA.MX', 'sofia@prueba.mx', 'sOfIa@prueba.mx', 'Sofia@prueba.mx'];
    for (const forma of formas) expect((await codigo(forma)).status).toBe(200);
    expect(correosA(CON)).toBe(CODIGOS.porCorreo15Min);
    expect((await codigo('SOFIA@prueba.mx')).status).toBe(429);
    expect(emailSpy).toHaveBeenCalledTimes(CODIGOS.porCorreo15Min);
  });

  it('una ráfaga a caballo del cambio de día: cada día tiene sus 25 de sin cuenta, ni uno más, y el día nuevo empieza de cero', async () => {
    const pedir = (cuando: Date, dia: string) => Promise.all(Array.from({ length: 30 }, (_, i) => codigoDeHoyLleno(db, 'sign-in', `${dia}${i}@prueba.mx`, cuando)));
    const ayer = await pedir(new Date(SIETE.getTime() - 1), 'a');
    expect(ayer.filter((r) => r === null)).toHaveLength(CODIGOS.sinCuentaAlDia);
    expect(await codigoDeHoyLleno(db, 'sign-in', CON, new Date(SIETE.getTime() - 1))).toBeNull();
    const hoy = await pedir(SIETE, 'h');
    expect(hoy.filter((r) => r === null)).toHaveLength(CODIGOS.sinCuentaAlDia);
    const [total] = await db.select().from(studentRateLimit).where(eq(studentRateLimit.key, 'correo:codigo:todas'));
    expect(total).toMatchObject({ count: CODIGOS.sinCuentaAlDia, lastRequest: SIETE.getTime() + 24 * 60 * MIN });
  });

  it('los pedidos que el tope del día rechazó justo antes de las 7 PM no le quitan los del día nuevo', async () => {
    for (let i = 0; i < 5; i++) await puedePedirCodigo(db, CON, TARDE);
    for (let i = 0; i < 5; i++) await puedePedirCodigo(db, CON, mas(TARDE, 20));
    for (let i = 0; i < 5; i++) expect(await puedePedirCodigo(db, CON, mas(SIETE, -2))).toBe(false);
    expect(await puedePedirCodigo(db, CON, SIETE)).toBe(true);
  });

  it('equipo: los enlaces que no salieron porque el proveedor no dejó no gastan los del día; al volver, el siguiente sí llega', async () => {
    await syncCatalog(db);
    const equipo = createAuth(db);
    for (let i = 0; i <= ENLACES.alDia; i++) await insertMember(db, { name: `Coach ${i}`, email: `coach${i}@prueba.mx`, role: 'coach' }, null);
    const enlace = (email: string) => pide(equipo, BASE, '/api/auth/request-password-reset', { email, redirectTo: '/poner-contrasena' });
    emailSpy.mockRejectedValue(new ResendError(403, 'validation_error', 'el dominio'));
    for (let i = 0; i < ENLACES.alDia; i++) expect((await enlace(`coach${i}@prueba.mx`)).status).toBe(200);
    emailSpy.mockReset();
    emailSpy.mockImplementation(async () => undefined);
    const ultima = `coach${ENLACES.alDia}@prueba.mx`;
    expect((await enlace(ultima)).status).toBe(200);
    expect(correosA(ultima)).toBe(1);
  });
});

describe('cuántos van hoy y si están saliendo', () => {
  it('el conteo que llega en desorden: gana la respuesta más nueva, y una de ayer que llega tarde no revive ni su conteo ni su falla', async () => {
    const orden = [7, 2, 19, 0, 13, 5, 16, 9, 1, 18, 4, 11, 14, 3, 17, 8, 12, 6, 15, 10];
    // Cada 30 segundos: caben en los 10 minutos con los que se reconoce un reloj adelantado.
    await Promise.all(orden.map((i) => salio(i, mas(TARDE, i / 2))));
    expect(await correosDeHoy(db, mas(TARDE, 20))).toBe(19);
    await salio(2, mas(SIETE, 5));
    await salio(99, mas(SIETE, -1));
    await anotarRespuesta(db, { a: mas(SIETE, -2), usados: 100, falla: 'cupo' });
    expect(await correosDeHoy(db, mas(SIETE, 6))).toBe(2);
    expect(await salidaDeCorreo(db, mas(SIETE, 6))).toEqual({ sale: true });
  });

  it('un encabezado raro no se toma por un conteo', async () => {
    const vistos: Respuesta[] = [];
    for (const valor of ['', '12, 13', '-1', '1e3', '12.5', '+12', '0x10', '1234567890', 'NaN']) {
      const contesta = (async () => new Response('{}', { status: 200, headers: valor ? { 'x-resend-daily-quota': valor } : {} })) as unknown as typeof fetch;
      await resendDriver('llave', 'LÜMA <hola@prueba.mx>', contesta, 1_000, (r) => vistos.push(r)).send({ to: CON, subject: 's', text: 't', html: 'h' });
    }
    expect(vistos.map((r) => r.usados)).toEqual(Array.from({ length: 9 }, () => null));
    expect(vistos.every((r) => r.falla === null)).toBe(true);
  });

  it('recién cambiado el día, un rechazo por cupo que todavía trae el conteo de ayer no deja el día nuevo como agotado', async () => {
    await anotarRespuesta(db, { a: mas(SIETE, 3), usados: 100, falla: 'cupo' });
    expect(await salidaDeCorreo(db, mas(SIETE, 5))).toEqual({ sale: false, motivo: 'cupo', hasta: mas(SIETE, 13) });
    // Pasados los 10 minutos se vuelve a probar: no se da por perdido hasta mañana.
    expect(await salidaDeCorreo(db, mas(SIETE, 14))).toEqual({ sale: true });
    expect(await esperaPorCupo(db, 'recordatorio', mas(SIETE, 14))).toBe(false);
  });

  it('con 100 gastados, si después un correo sí sale (y ya no trae conteo), se deja de decir que no salen', async () => {
    await salio(100);
    expect(await salidaDeCorreo(db, mas(TARDE, 1))).toMatchObject({ sale: false, motivo: 'cupo' });
    await salio(null, mas(TARDE, 30));
    expect(await salidaDeCorreo(db, mas(TARDE, 31))).toEqual({ sale: true });
    expect(await esperaPorCupo(db, 'recordatorio', mas(TARDE, 31))).toBe(false);
  });

  it('una respuesta anotada con el reloj adelantado no tapa a las que llegan con la hora ya corregida', async () => {
    await anotarRespuesta(db, { a: mas(TARDE, 30), usados: null, falla: 'cupo' });
    await salio(12, mas(TARDE, 1));
    expect(await salidaDeCorreo(db, mas(TARDE, 2))).toEqual({ sale: true });
  });
});

describe('el correo de una cancelación o de un cambio de hora', () => {
  let studio: Studio;
  let sofia: string;
  let emails: EmailMessage[];
  let pushes: string[];
  let pushResult: Awaited<ReturnType<PushSender>>;
  const BOOKED = at('2026-11-23', '09:00');
  const NOON = at('2026-11-23', '12:00');
  const CAIDO = new ResendError(503, null, 'Service Unavailable');
  const SIN_CUPO = new ResendError(429, 'daily_quota_exceeded', '{}');
  /** `min` minutos después del mediodía, y un instante más: la toma pide que ya haya pasado su hora. */
  const a = (min: number) => new Date(NOON.getTime() + min * MIN + 1);
  const hora = (hhmm: string, masMs = 0) => new Date(at('2026-11-23', hhmm).getTime() + masMs);

  beforeEach(async () => {
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, BOOKED);
    emails = [];
    pushes = [];
    pushResult = 'ok';
  });

  const deps = (over: Partial<DeliveryDeps> = {}): DeliveryDeps => ({
    sendEmail: async (m) => {
      emails.push(m);
    },
    push: async (to) => {
      pushes.push(to.endpoint);
      return pushResult;
    },
    origin: 'https://reservas.lumapilates.mx',
    assetsBase: 'https://app.lumapilates.mx/correo',
    clock: () => 0,
    ...over,
  });
  const vuelta = (cuando: Date, over: Partial<DeliveryDeps> = {}) => deliverPending(db, cuando, deps(over));
  const falla = (err: unknown) => async (m: EmailMessage) => {
    emails.push(m);
    throw err;
  };
  const row = async (id: string) => (await db.select().from(studentNotification).where(eq(studentNotification.id, id)))[0];
  const deTipo = (kind: string) => db.select().from(studentNotification).where(eq(studentNotification.kind, kind));
  const creadosA = (cuando: Date) => db.update(studentNotification).set({ createdAt: cuando });
  async function conAparato(studentId: string) {
    const sid = randomUUID();
    await db.insert(studentSession).values({ id: sid, token: randomUUID(), userId: studentId, expiresAt: at('2026-12-31', '00:00') });
    await savePushDevice(db, { studentId, sessionId: sid, raw: { endpoint: `https://fcm.googleapis.com/fcm/send/${sid}`, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }, userAgent: '', now: BOOKED });
  }
  /** Sofía reserva (ella misma: no deja aviso) la clase de hoy a esa hora. */
  async function reservada(hhmm: string) {
    const cls = await makeClass(db, studio, '2026-11-23', hhmm);
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    return { cls, bookingId };
  }
  /** El estudio cancela la clase de las 3 PM; el aviso queda creado al mediodía. */
  async function claseCancelada(hhmm = '15:00') {
    const { cls } = await reservada(hhmm);
    await cancelClass(db, SISTEMA, { classId: cls }, BOOKED);
    await creadosA(NOON);
    return (await deTipo('clase_cancelada'))[0].id;
  }

  it('un reinicio entre el rechazo y el reintento: al volver sale una vez, con la misma llave y sin repetir el celular', async () => {
    await conAparato(sofia);
    const id = await claseCancelada();
    expect(await vuelta(NOON, { sendEmail: falla(CAIDO) })).toBe(0);
    // El servidor estuvo abajo dos horas; lo pendiente está en la base.
    expect(await vuelta(hora('14:30'))).toBe(1);
    expect(await row(id)).toMatchObject({ emailResult: 'enviado', pushResult: 'enviado' });
    expect(emails.map((e) => e.idempotencyKey)).toEqual([`aviso-${id}-correo`, `aviso-${id}-correo`]);
    expect(pushes).toHaveLength(1);
    expect(await vuelta(hora('14:45'))).toBe(0);
    expect(emails).toHaveLength(2);
  });

  it('si el servidor vuelve cuando la clase ya empezó, el reintento ya no sale: se reintenta antes de la clase', async () => {
    const id = await claseCancelada();
    await vuelta(NOON, { sendEmail: falla(CAIDO) });
    expect(await vuelta(hora('15:10'))).toBe(1);
    expect(emails).toHaveLength(1);
    expect(await row(id)).toMatchObject({ emailResult: 'fallo', deliveredAt: hora('15:10') });
  });

  it('con tope: con el proveedor caído un día entero, los intentos son pocos, todos con la misma llave, y se cierra antes de la clase', async () => {
    await conAparato(sofia);
    const cls = await makeClass(db, studio, '2026-11-24', '11:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    await cancelClass(db, SISTEMA, { classId: cls }, BOOKED);
    await creadosA(NOON);
    const [{ id }] = await deTipo('clase_cancelada');
    let t = NOON;
    for (let i = 0; i < 60; i++) {
      await vuelta(t, { sendEmail: falla(CAIDO) });
      const r = await row(id);
      if (r.deliveredAt) break;
      t = new Date(r.claimedAt!.getTime() + CLAIM_STALE_MS + 1);
    }
    const fin = await row(id);
    expect(fin).toMatchObject({ emailResult: 'fallo', pushResult: 'enviado' });
    expect(fin.deliveredAt).not.toBeNull();
    expect(t.getTime()).toBeLessThan(at('2026-11-24', '11:00').getTime());
    // Uno por hora, más los primeros, que van más seguidos.
    expect(emails.length).toBeLessThanOrEqual(40);
    expect(new Set(emails.map((e) => e.idempotencyKey)).size).toBe(1);
    expect(pushes).toHaveLength(1);
    expect(estadoDe({ ...fin, pushResult: 'sin_aparato' })).toBe('no_le_llego');
  });

  it('sin cupo y clases a las 6, 7 y 8 PM: solo la de las 8 espera a las 7:01; recién renovado se prueba otra vez a los 10 minutos; el equipo ve las tres como «no le llegó» hasta que sale', async () => {
    const ids: Record<string, string> = {};
    for (const hhmm of ['18:00', '19:00', '20:00']) {
      const { cls, bookingId } = await reservada(hhmm);
      await cancelClass(db, SISTEMA, { classId: cls }, BOOKED);
      ids[hhmm] = (await deTipo('clase_cancelada')).find((x) => x.dedupeKey.includes(bookingId))!.id;
    }
    await creadosA(hora('17:00'));
    expect(await vuelta(hora('17:00'), { sendEmail: falla(SIN_CUPO) })).toBe(2);
    const estados = async () => Promise.all(['18:00', '19:00', '20:00'].map(async (h) => estadoDe(await row(ids[h]))));
    expect(await estados()).toEqual(['no_le_llego', 'no_le_llego', 'no_le_llego']);
    expect(await row(ids['20:00'])).toMatchObject({ emailResult: 'fallo', deliveredAt: null });
    // A las 7:01 el proveedor todavía cuenta el día anterior.
    expect(await vuelta(hora('19:01', 1), { sendEmail: falla(SIN_CUPO) })).toBe(0);
    expect(await estados()).toEqual(['no_le_llego', 'no_le_llego', 'no_le_llego']);
    expect(await vuelta(hora('19:11'))).toBe(0);
    expect(await vuelta(hora('19:11', 2))).toBe(1);
    expect(await estados()).toEqual(['no_le_llego', 'no_le_llego', 'le_llego']);
    const deLasOcho = emails.filter((e) => e.idempotencyKey === `aviso-${ids['20:00']}-correo`);
    expect(deLasOcho).toHaveLength(3);
    expect(emails).toHaveLength(5);
  });

  it('muchas cancelaciones juntas con el proveedor lento: la vuelta para a su tope de tiempo, no pierde ninguna y cada alumna recibe su correo una sola vez', async () => {
    const reservas: string[] = [];
    for (const hhmm of ['15:00', '16:00', '17:00']) {
      const cls = await makeClass(db, studio, '2026-11-23', hhmm);
      reservas.push(...(await fillClass(db, cls, BOOKED)).map((r) => r.bookingId));
      await cancelClass(db, SISTEMA, { classId: cls }, BOOKED);
    }
    await creadosA(NOON);
    let reloj = 0;
    const lento = async (m: EmailMessage) => {
      emails.push(m);
      reloj += MIN;
      throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
    };
    expect(await vuelta(NOON, { clock: () => reloj, sendEmail: lento })).toBe(0);
    expect(emails).toHaveLength(4);
    const pendientes = await deTipo('clase_cancelada');
    expect(pendientes).toHaveLength(15);
    expect(pendientes.every((x) => x.deliveredAt === null)).toBe(true);
    expect(pendientes.filter((x) => x.emailResult === 'fallo')).toHaveLength(4);
    expect(pendientes.filter((x) => x.claimedAt === null)).toHaveLength(11);
    // El proveedor vuelve.
    emails = [];
    await vuelta(a(10));
    await vuelta(a(11));
    expect(emails).toHaveLength(15);
    expect(new Set(emails.map((e) => e.to)).size).toBe(15);
    expect((await deTipo('clase_cancelada')).every((x) => x.emailResult === 'enviado' && x.deliveredAt !== null)).toBe(true);
    expect(reservas).toHaveLength(15);
  });

  it('la clase se mueve dos veces mientras se reintenta: el aviso del primer cambio se cierra y solo sale el del último', async () => {
    const { cls } = await reservada('15:00');
    await moveClass(db, SISTEMA, { classId: cls, time: '16:00' }, NOON);
    const [primero] = await deTipo('clase_movida');
    expect(await vuelta(a(0), { sendEmail: falla(CAIDO) })).toBe(0);
    await moveClass(db, SISTEMA, { classId: cls, time: '17:00' }, a(1));
    const segundo = (await deTipo('clase_movida')).find((x) => x.id !== primero.id)!;
    await vuelta(a(3));
    await vuelta(a(20));
    expect(await row(primero.id)).toMatchObject({ emailResult: 'fallo' });
    expect((await row(primero.id)).deliveredAt).not.toBeNull();
    expect(await row(segundo.id)).toMatchObject({ emailResult: 'enviado' });
    expect(emails.map((e) => e.idempotencyKey)).toEqual([`aviso-${primero.id}-correo`, `aviso-${segundo.id}-correo`]);
  });

  it('la alumna cambia de correo mientras se reintenta: sale una vez, al correo nuevo', async () => {
    const id = await claseCancelada();
    await vuelta(NOON, { sendEmail: falla(CAIDO) });
    await db.update(student).set({ email: 'sofia.nueva@prueba.mx' }).where(eq(student.id, sofia));
    expect(await vuelta(a(1))).toBe(1);
    expect(emails.map((e) => e.to)).toEqual([`${sofia}@prueba.mx`, 'sofia.nueva@prueba.mx']);
    expect(await row(id)).toMatchObject({ emailResult: 'enviado' });
  });

  it('la alumna se borra a la mitad del envío: la vuelta no truena y no queda nada por reintentar', async () => {
    await claseCancelada();
    const seBorra = async (m: EmailMessage) => {
      emails.push(m);
      await db.delete(studentNotification).where(eq(studentNotification.studentId, sofia));
      await db.update(student).set({ active: false, email: 'borrada@prueba.mx', name: 'Alumna borrada' }).where(eq(student.id, sofia));
      throw CAIDO;
    };
    await expect(vuelta(NOON, { sendEmail: seBorra })).resolves.toBe(0);
    expect(await vuelta(a(1))).toBe(0);
    expect(await vuelta(a(30))).toBe(0);
    expect(emails).toHaveLength(1);
  });

  it('cancelada por error y vuelta a reservar mientras se reintenta: el correo de la cancelación ya no sale después', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '20:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    await cancelBooking(db, { kind: 'equipo', id: 'recepcion' }, { studentId: sofia, bookingId }, NOON);
    await creadosA(NOON);
    const [aviso] = await deTipo('reserva_cancelada');
    expect(aviso).toBeDefined();
    await vuelta(a(0), { sendEmail: falla(SIN_CUPO) });
    expect(await row(aviso.id)).toMatchObject({ emailResult: 'fallo', deliveredAt: null });
    // Recepción la vuelve a anotar en la misma clase a los cinco minutos.
    await book(db, SISTEMA, { studentId: sofia, classId: cls }, a(5));
    await vuelta(a(6));
    await vuelta(hora('19:01', 1));
    // Está anotada en la clase de las 8 PM: no le llega, una hora antes, un correo que dice que se canceló.
    expect(emails.filter((e) => e.idempotencyKey?.startsWith(`aviso-${aviso.id}-`))).toHaveLength(1);
    expect((await row(aviso.id)).deliveredAt).not.toBeNull();
  });

  it('día cerrado por error, reabierto y vuelta a reservar mientras se reintenta: el correo de «se canceló» ya no sale después', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '20:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, BOOKED);
    await closeDay(db, SISTEMA, { date: '2026-11-23', todas: true }, NOON);
    await creadosA(NOON);
    const [aviso] = await deTipo('clase_cancelada');
    expect(aviso).toBeDefined();
    await vuelta(a(0), { sendEmail: falla(SIN_CUPO) });
    expect(await row(aviso.id)).toMatchObject({ emailResult: 'fallo', deliveredAt: null });
    expect(await reabrir(db, SISTEMA, { date: '2026-11-23', parte: 'dia' }, a(5))).toMatchObject({ reabiertas: 1 });
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, a(6));
    expect((await db.select().from(booking).where(eq(booking.classId, cls))).some((b) => b.status === 'reservada')).toBe(true);
    await vuelta(hora('19:01', 1));
    expect(emails.filter((e) => e.idempotencyKey?.startsWith(`aviso-${aviso.id}-`))).toHaveLength(1);
  });

  it('el recordatorio que esperó el cupo: si recién renovado el proveedor todavía dice que no hay, se prueba otra vez pronto y sale antes de la clase de las 8', async () => {
    await conAparato(sofia);
    pushResult = 'error';
    const { cls, bookingId } = await reservada('20:00');
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    await notifyStudent(db, sofia, notices.recordatorio(bookingId, await classLabel(db, c), 1, '2026-11-23', '2026-11-23'));
    await creadosA(NOON);
    await salio(85, hora('12:00', -MIN));
    expect(await vuelta(NOON)).toBe(0);
    // 7:01 PM: otro correo acaba de salir rechazado por cupo (el conteo de ayer todavía no se limpia).
    await anotarRespuesta(db, { a: hora('19:01'), usados: null, falla: 'cupo' });
    expect(await vuelta(hora('19:01', 1))).toBe(0);
    expect((await deTipo('recordatorio'))[0]).toMatchObject({ emailResult: null, deliveredAt: null });
    await vuelta(hora('19:13'));
    expect((await deTipo('recordatorio'))[0]).toMatchObject({ emailResult: 'enviado' });
    expect(emails).toHaveLength(1);
    expect(pushes).toHaveLength(1);
  });
});
