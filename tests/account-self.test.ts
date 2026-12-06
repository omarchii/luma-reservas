import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, user } from '@/db/schema';
import { getAccountExtras, markPasswordChanged, setEmailOnRequests, setMyName } from '@/lib/accounts/self';
import { longDateShort, sessionStartLabel } from '@/lib/dates';
import { UserFacingError } from '@/lib/errors';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

const nameOf = async (id: string) => (await db.select({ name: user.name }).from(user).where(eq(user.id, id)))[0].name;

describe('setMyName', () => {
  it('cambia el nombre de la cuenta, sin espacios de más, y lo anota', async () => {
    const me = await makeMember(db, { name: 'Ximena', role: 'coach', permissions: [] });
    expect(await setMyName(db, me, { name: '  Xime  ' })).toBe('Xime');
    expect(await nameOf(me.id)).toBe('Xime');
    const rows = await db.select().from(auditLog).where(eq(auditLog.actorId, me.id));
    expect(rows.map((r) => r.summary)).toEqual(['Cambió su nombre de Ximena a Xime']);
  });

  it('con el mismo nombre no anota nada', async () => {
    const me = await makeMember(db, { name: 'Ximena' });
    expect(await setMyName(db, me, { name: 'Ximena ' })).toBe('Ximena');
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it('un nombre vacío no se acepta', async () => {
    const me = await makeMember(db, { name: 'Ximena' });
    const err = await setMyName(db, me, { name: '   ' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UserFacingError);
    expect((err as Error).message).toBe('Escribe tu nombre.');
    expect(await nameOf(me.id)).toBe('Ximena');
  });

  it('un nombre de más de 60 letras no se acepta', async () => {
    const me = await makeMember(db, { name: 'Ximena' });
    await expect(setMyName(db, me, { name: 'x'.repeat(61) })).rejects.toThrow('Tu nombre puede tener hasta 60 letras.');
  });

  it('solo cambia la cuenta propia', async () => {
    const me = await makeMember(db, { name: 'Ximena' });
    const other = await makeMember(db, { name: 'Gaby' });
    await setMyName(db, me, { name: 'Xime' });
    expect(await nameOf(other.id)).toBe('Gaby');
  });
});

describe('fecha de la contraseña', () => {
  it('una cuenta nueva no tiene fecha y tiene los avisos por correo encendidos', async () => {
    const me = await makeMember(db);
    expect(await getAccountExtras(db, me.id)).toEqual({ passwordChangedAt: null, emailOnRequests: true });
  });

  it('markPasswordChanged llena la fecha', async () => {
    const me = await makeMember(db);
    const when = new Date('2026-11-02T18:00:00Z');
    await markPasswordChanged(db, me.id, when);
    expect((await getAccountExtras(db, me.id)).passwordChangedAt?.getTime()).toBe(when.getTime());
  });
});

describe('cuándo la cambió', () => {
  const now = new Date('2026-11-20T17:40:00Z');
  it('lleva el año solo si no es el de ahora', () => {
    expect(longDateShort(new Date('2026-11-02T17:00:00Z'), now)).toBe('2 de noviembre');
    expect(longDateShort(new Date('2025-11-02T17:00:00Z'), now)).toBe('2 de noviembre de 2025');
  });
});

describe('cuándo entró', () => {
  const now = new Date('2026-11-20T17:40:00Z'); // 12:40 p. m. en Cancún
  it('dice hoy, ayer o la fecha', () => {
    expect(sessionStartLabel(new Date('2026-11-20T17:40:00Z'), now)).toBe('hoy a las 12:40 p. m.');
    expect(sessionStartLabel(new Date('2026-11-20T00:12:00Z'), now)).toBe('ayer a las 7:12 p. m.');
    expect(sessionStartLabel(new Date('2026-11-12T18:00:00Z'), now)).toBe('el 12 de noviembre de 2026');
  });
  it('«a la 1:00», en la mañana y en la tarde', () => {
    const tarde = new Date('2026-11-20T20:00:00Z'); // 3:00 p. m. en Cancún
    expect(sessionStartLabel(new Date('2026-11-20T18:05:00Z'), tarde)).toBe('hoy a la 1:05 p. m.');
    expect(sessionStartLabel(new Date('2026-11-20T06:20:00Z'), tarde)).toBe('hoy a la 1:20 a. m.');
  });
});

describe('setEmailOnRequests', () => {
  it('apaga y enciende el correo de las propuestas', async () => {
    const me = await makeMember(db, { name: 'Ximena' });
    expect(await setEmailOnRequests(db, me, false)).toBe(false);
    expect((await getAccountExtras(db, me.id)).emailOnRequests).toBe(false);
    expect(await setEmailOnRequests(db, me, true)).toBe(true);
    expect((await getAccountExtras(db, me.id)).emailOnRequests).toBe(true);
    const rows = await db.select().from(auditLog).where(eq(auditLog.actorId, me.id));
    expect(rows.map((r) => [r.action, r.summary])).toEqual(
      expect.arrayContaining([
        ['cuenta.avisos', 'Apagó el correo de las propuestas'],
        ['cuenta.avisos', 'Encendió el correo de las propuestas'],
      ]),
    );
    expect(rows).toHaveLength(2);
  });

  it('sin permiso de revisar solicitudes da error y no cambia nada', async () => {
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    await expect(setEmailOnRequests(db, coach, false)).rejects.toThrow('No tienes permiso');
    expect((await getAccountExtras(db, coach.id)).emailOnRequests).toBe(true);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });
});
