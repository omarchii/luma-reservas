import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { pushSubscription, student, studentNotification, studentNotificationPref, studentSession } from '@/db/schema';
import { isPgCode, isUniqueViolation } from '@/lib/errors';
import { createTestDb } from './helpers/db';

const isCheckViolation = (err: unknown) => isPgCode(err, '23514');
const DAY = 86_400_000;

let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: 'Sofía', email: 'sofia@prueba.mx' });
});

async function session(token = randomUUID()) {
  const sid = randomUUID();
  await db.insert(studentSession).values({ id: sid, token, userId: id, expiresAt: new Date(Date.now() + DAY) });
  return sid;
}

const device = (sessionId: string, endpoint = 'https://fcm.googleapis.com/fcm/send/abc') => ({
  studentId: id,
  sessionId,
  endpoint,
  p256dh: 'p'.repeat(87),
  auth: 'a'.repeat(22),
});

describe('las tablas de los avisos', () => {
  it('los interruptores nacen todos encendidos', async () => {
    await db.insert(studentNotificationPref).values({ studentId: id });
    const [p] = await db.select().from(studentNotificationPref).where(eq(studentNotificationPref.studentId, id));
    expect(p).toMatchObject({ email: true, app: true, recordatorio: true, lugar: true, paquete: true });
  });

  it('un aparato por dirección de push', async () => {
    const sid = await session();
    await db.insert(pushSubscription).values(device(sid));
    await expect(db.insert(pushSubscription).values(device(sid))).rejects.toSatisfy(isUniqueViolation);
  });

  it('al borrar la sesión se borra su aparato', async () => {
    const sid = await session();
    await db.insert(pushSubscription).values(device(sid));
    await db.delete(studentSession).where(eq(studentSession.id, sid));
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
  });

  it('un aviso nuevo está pendiente de mandar; su resultado solo admite los valores conocidos', async () => {
    const [n] = await db.insert(studentNotification).values({ studentId: id, kind: 'meta', title: 'Tomaste tu primera clase', href: '/mis-clases/camino', dedupeKey: 'meta:1' }).returning();
    expect(n).toMatchObject({ claimedAt: null, deliveredAt: null, emailResult: null, pushResult: null });
    await db.update(studentNotification).set({ emailResult: 'enviado', pushResult: 'sin_aparato' }).where(eq(studentNotification.id, n.id));
    await expect(db.update(studentNotification).set({ emailResult: 'sin_aparato' }).where(eq(studentNotification.id, n.id))).rejects.toSatisfy(isCheckViolation);
    await expect(db.update(studentNotification).set({ pushResult: 'otro' }).where(eq(studentNotification.id, n.id))).rejects.toSatisfy(isCheckViolation);
  });
});
