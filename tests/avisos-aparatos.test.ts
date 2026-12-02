import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { pushSubscription, studentSession } from '@/db/schema';
import { MAX_DEVICES, deviceLabel, devicesFor, forgetEndpoint, isPushEndpoint, markSent, removePushDevice, savePushDevice } from '@/lib/avisos/aparatos';
import { UserFacingError } from '@/lib/errors';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

const DAY = 86_400_000;
const NOW = new Date('2026-11-23T16:00:00Z');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

let db: Db;
let sofia: string;
let sid: string;

async function session(studentId: string, expiresAt = new Date(NOW.getTime() + DAY)) {
  const id = randomUUID();
  await db.insert(studentSession).values({ id, token: randomUUID(), userId: studentId, expiresAt });
  return id;
}

const sub = (endpoint = 'https://fcm.googleapis.com/fcm/send/abc123') => ({
  endpoint,
  expirationTime: null,
  keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
});

beforeEach(async () => {
  db = await createTestDb();
  sofia = await makeStudent(db);
  sid = await session(sofia);
});

describe('qué dirección de push se acepta (lectura 6)', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://web.push.apple.com/QGx1bWEuZXhhbXBsZQ',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
    'https://wns2-par02p.notify.windows.com/w/?token=BQYAAAB%2bQk%3d',
  ])('sí: %s', (url) => expect(isPushEndpoint(url)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com:8443/fcm/send/abc',
    'https://user:pw@fcm.googleapis.com/x',
    'https://fcm.googleapis.com.malo.mx/x',
    'https://localhost/x',
    'https://10.0.0.5/x',
    'no es una dirección',
    // web-push lee la dirección con url.parse: estas pasarían new URL() pero irían a otro lado.
    'https://postgres%2enotify%2ewindows%2ecom/x',
    'https://fcm%2egoogleapis%2ecom/x',
    'https:/fcm.googleapis.com/x',
    'https:fcm.googleapis.com/x',
    'https://FCM.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com:443/fcm/send/abc',
    ' https://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com/fcm/send/abc ',
  ])('no: %s', (url) => expect(isPushEndpoint(url)).toBe(false));
});

describe('guardar el aparato', () => {
  it('lo guarda con su sesión y cómo se llama', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: IPHONE, now: NOW });
    const [d] = await db.select().from(pushSubscription);
    expect(d).toMatchObject({ studentId: sofia, sessionId: sid, endpoint: sub().endpoint, device: 'iPhone' });
  });

  it('guardarlo otra vez lo pone al día; si entró otra alumna en ese teléfono, pasa a ella', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: IPHONE, now: NOW });
    const ana = await makeStudent(db, 'Ana');
    const sidAna = await session(ana);
    const later = new Date(NOW.getTime() + 60_000);
    await savePushDevice(db, { studentId: ana, sessionId: sidAna, raw: sub(), userAgent: IPHONE, now: later });
    const rows = await db.select().from(pushSubscription);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ studentId: ana, sessionId: sidAna, lastSeenAt: later });
  });

  it('rechaza una dirección que no es de un servicio de push y llaves mal formadas', async () => {
    const msg = new UserFacingError('No pudimos activar los avisos en este aparato.');
    await expect(savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub('https://malo.mx/x'), userAgent: '', now: NOW })).rejects.toThrow(msg);
    await expect(savePushDevice(db, { studentId: sofia, sessionId: sid, raw: { ...sub(), keys: { p256dh: 'corta', auth: 'a'.repeat(22) } }, userAgent: '', now: NOW })).rejects.toThrow(msg);
    await expect(savePushDevice(db, { studentId: sofia, sessionId: sid, raw: 'x', userAgent: '', now: NOW })).rejects.toThrow(msg);
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
  });

  it('rechaza llaves que no decodifican a lo que deben (p256dh: 65 bytes con 0x04; auth: 16 bytes)', async () => {
    const msg = new UserFacingError('No pudimos activar los avisos en este aparato.');
    await expect(savePushDevice(db, { studentId: sofia, sessionId: sid, raw: { ...sub(), keys: { p256dh: 'A'.repeat(87), auth: 'a'.repeat(22) } }, userAgent: '', now: NOW })).rejects.toThrow(msg);
    await expect(savePushDevice(db, { studentId: sofia, sessionId: sid, raw: { ...sub(), keys: { p256dh: 'B'.repeat(88), auth: 'a'.repeat(22) } }, userAgent: '', now: NOW })).rejects.toThrow(msg);
    await expect(savePushDevice(db, { studentId: sofia, sessionId: sid, raw: { ...sub(), keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(24) } }, userAgent: '', now: NOW })).rejects.toThrow(msg);
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
  });

  it(`hasta ${MAX_DEVICES} por alumna: se va el que lleva más tiempo sin abrir la app`, async () => {
    for (let i = 0; i <= MAX_DEVICES; i++) {
      await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(`https://fcm.googleapis.com/fcm/send/n${i}`), userAgent: '', now: new Date(NOW.getTime() + i * 60_000) });
    }
    const rows = await db.select().from(pushSubscription);
    expect(rows).toHaveLength(MAX_DEVICES);
    expect(rows.map((r) => r.endpoint)).not.toContain('https://fcm.googleapis.com/fcm/send/n0');
  });

  it('el recién guardado nunca se va en el recorte, aunque los demás digan una hora más tarde', async () => {
    const later = new Date(NOW.getTime() + 60_000);
    for (let i = 0; i < MAX_DEVICES; i++) {
      await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(`https://fcm.googleapis.com/fcm/send/n${i}`), userAgent: '', now: later });
    }
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub('https://fcm.googleapis.com/fcm/send/nuevo'), userAgent: '', now: NOW });
    const rows = await db.select().from(pushSubscription);
    expect(rows).toHaveLength(MAX_DEVICES);
    expect(rows.map((r) => r.endpoint)).toContain('https://fcm.googleapis.com/fcm/send/nuevo');
  });

  it('poner al día un aparato viejo lo salva del recorte', async () => {
    for (let i = 0; i < MAX_DEVICES; i++) {
      await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(`https://fcm.googleapis.com/fcm/send/n${i}`), userAgent: '', now: new Date(NOW.getTime() + i * 60_000) });
    }
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub('https://fcm.googleapis.com/fcm/send/n0'), userAgent: '', now: new Date(NOW.getTime() + MAX_DEVICES * 60_000) });
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub('https://fcm.googleapis.com/fcm/send/otro'), userAgent: '', now: new Date(NOW.getTime() + (MAX_DEVICES + 1) * 60_000) });
    const endpoints = (await db.select().from(pushSubscription)).map((r) => r.endpoint);
    expect(endpoints).toHaveLength(MAX_DEVICES);
    expect(endpoints).toContain('https://fcm.googleapis.com/fcm/send/n0');
    expect(endpoints).not.toContain('https://fcm.googleapis.com/fcm/send/n1');
  });
});

describe('quitar y usar los aparatos', () => {
  it('quitar solo quita el suyo', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: '', now: NOW });
    const ana = await makeStudent(db, 'Ana');
    await removePushDevice(db, ana, sub().endpoint);
    expect(await db.select().from(pushSubscription)).toHaveLength(1);
    await removePushDevice(db, sofia, sub().endpoint);
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
  });

  it('solo se usan los de una sesión vigente', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: '', now: NOW });
    const old = await session(sofia, new Date(NOW.getTime() - 1));
    await savePushDevice(db, { studentId: sofia, sessionId: old, raw: sub('https://fcm.googleapis.com/fcm/send/vieja'), userAgent: '', now: NOW });
    expect((await devicesFor(db, sofia, NOW)).map((d) => d.endpoint)).toEqual([sub().endpoint]);
  });

  it('no se usa un aparato ligado a la sesión de otra alumna', async () => {
    const ana = await makeStudent(db, 'Ana');
    const sidAna = await session(ana);
    await savePushDevice(db, { studentId: sofia, sessionId: sidAna, raw: sub(), userAgent: '', now: NOW });
    expect(await devicesFor(db, sofia, NOW)).toHaveLength(0);
  });

  it('el que ya no acepta se olvida; el que recibió anota cuándo', async () => {
    await savePushDevice(db, { studentId: sofia, sessionId: sid, raw: sub(), userAgent: '', now: NOW });
    const [d] = await devicesFor(db, sofia, NOW);
    await markSent(db, d.id, NOW);
    expect((await db.select().from(pushSubscription).where(eq(pushSubscription.id, d.id)))[0].lastSentAt).toEqual(NOW);
    await forgetEndpoint(db, d.endpoint);
    expect(await devicesFor(db, sofia, NOW)).toHaveLength(0);
  });
});

describe('cómo se llama el aparato', () => {
  it.each([
    [IPHONE, 'iPhone'],
    ['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 'iPad'],
    ['Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/130.0 Mobile', 'Android'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0', 'Computadora'],
  ])('%s', (ua, label) => expect(deviceLabel(ua)).toBe(label));
});
