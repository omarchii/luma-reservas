import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student, studentAccount, studentHealth, studentRateLimit, studentSession, studentVerification } from '@/db/schema';
import { isPgCode, isUniqueViolation } from '@/lib/errors';
import { createTestDb } from './helpers/db';

const isCheckViolation = (err: unknown) => isPgCode(err, '23514');

let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: '', email: 'sofia@prueba.mx' });
});

describe('migración 0017', () => {
  it('la alumna nace sin datos, sin términos y sin que se le haya pedido lo de salud', async () => {
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s).toMatchObject({
      lastName: '',
      phone: null,
      birthDate: null,
      termsAcceptedAt: null,
      termsVersion: null,
      healthAskedAt: null,
      memberSince: null,
      noClassesNoticeAt: null,
      scheduleView: null,
      active: true,
    });
  });

  it('recuerda si ya le salió el aviso de «sin clases» y si ve el horario por día o por semana', async () => {
    const when = new Date('2026-12-03T14:00:00Z');
    await db.update(student).set({ noClassesNoticeAt: when, scheduleView: 'semana' }).where(eq(student.id, id));
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s.noClassesNoticeAt?.toISOString()).toBe(when.toISOString());
    expect(s.scheduleView).toBe('semana');
    await db.update(student).set({ scheduleView: 'dia' }).where(eq(student.id, id));
    await expect(db.update(student).set({ scheduleView: 'mes' as 'dia' }).where(eq(student.id, id))).rejects.toSatisfy(isCheckViolation);
  });

  it('guarda sus datos', async () => {
    const when = new Date('2026-11-25T15:00:00Z');
    await db
      .update(student)
      .set({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 214 5530', birthDate: '1995-03-14', termsAcceptedAt: when, termsVersion: '2026-11', memberSince: '2026-11-25' })
      .where(eq(student.id, id));
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s).toMatchObject({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 214 5530', birthDate: '1995-03-14', termsVersion: '2026-11', memberSince: '2026-11-25' });
    expect(s.termsAcceptedAt?.toISOString()).toBe(when.toISOString());
  });

  it('un token por sesión, y sus sesiones, cuentas y salud se van con la alumna', async () => {
    const session = { id: randomUUID(), token: 'tok-1', userId: id, expiresAt: new Date('2027-02-23T00:00:00Z') };
    await db.insert(studentSession).values(session);
    await expect(db.insert(studentSession).values({ ...session, id: randomUUID() })).rejects.toSatisfy(isUniqueViolation);
    await db.insert(studentAccount).values({ id: randomUUID(), accountId: 'g-1', providerId: 'google', userId: id });
    await db.insert(studentHealth).values({ studentId: id, hasInjury: true, injury: 'Rodilla derecha operada en 2024' });

    await db.delete(student).where(eq(student.id, id));

    expect(await db.select().from(studentSession)).toHaveLength(0);
    expect(await db.select().from(studentAccount)).toHaveLength(0);
    expect(await db.select().from(studentHealth)).toHaveLength(0);
  });

  it('una sola ficha de salud por alumna, que nace vacía (la lesión, «no contestó») y sin permiso', async () => {
    await db.insert(studentHealth).values({ studentId: id });
    const [h] = await db.select().from(studentHealth).where(eq(studentHealth.studentId, id));
    expect(h).toMatchObject({ hasInjury: null, injury: '', pregnant: null, emergencyName: '', emergencyPhone: '', consentAt: null, consentVersion: null, consentWithdrawnAt: null });
    await expect(db.insert(studentHealth).values({ studentId: id })).rejects.toSatisfy(isUniqueViolation);
  });

  it('el «cuál» de la lesión solo se guarda con «Sí»', async () => {
    await expect(db.insert(studentHealth).values({ studentId: id, hasInjury: false, injury: 'Rodilla' })).rejects.toSatisfy(isCheckViolation);
    await expect(db.insert(studentHealth).values({ studentId: id, hasInjury: null, injury: 'Rodilla' })).rejects.toSatisfy(isCheckViolation);
    await db.insert(studentHealth).values({ studentId: id, hasInjury: false });
    expect(await db.select().from(studentHealth)).toHaveLength(1);
  });

  it('no se retira un permiso de salud que no se dio', async () => {
    const when = new Date('2026-11-25T15:00:00Z');
    await expect(db.insert(studentHealth).values({ studentId: id, consentWithdrawnAt: when })).rejects.toSatisfy(isCheckViolation);
    await db.insert(studentHealth).values({ studentId: id, consentAt: when, consentVersion: '2026-11', consentWithdrawnAt: new Date('2026-11-26T15:00:00Z') });
    expect(await db.select().from(studentHealth)).toHaveLength(1);
  });

  it('los códigos y el límite de intentos tienen su tabla', async () => {
    await db.insert(studentVerification).values({ id: randomUUID(), identifier: 'sign-in-otp-sofia@prueba.mx', value: 'hash', expiresAt: new Date('2026-11-25T15:10:00Z') });
    await db.insert(studentRateLimit).values({ id: randomUUID(), key: '10.0.0.1|/sign-in/email-otp', count: 1, lastRequest: 1795658714779 });
    await expect(db.insert(studentRateLimit).values({ id: randomUUID(), key: '10.0.0.1|/sign-in/email-otp', count: 1, lastRequest: 1 })).rejects.toSatisfy(isUniqueViolation);
    expect(await db.select().from(studentVerification)).toHaveLength(1);
  });
});
