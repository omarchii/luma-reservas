import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { studentNotification } from '@/db/schema';
import { listInbox, markAllRead, markRead, unreadCount } from '@/lib/avisos/bandeja';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

let db: Db;
let sofia: string;
let ana: string;
const NOW = new Date('2026-11-23T16:00:00Z');

async function aviso(studentId: string, key: string, minutesAgo: number) {
  const [n] = await db
    .insert(studentNotification)
    .values({ studentId, kind: 'pausa_aceptada', title: `Aviso ${key}`, href: '/mis-clases', dedupeKey: key, createdAt: new Date(NOW.getTime() - minutesAgo * 60_000) })
    .returning();
  return n.id;
}

beforeEach(async () => {
  db = await createTestDb();
  sofia = await makeStudent(db);
  ana = await makeStudent(db, 'Ana');
});

describe('la bandeja', () => {
  it('lo más nuevo primero, con leído o no; solo los suyos', async () => {
    await aviso(sofia, 'a', 30);
    await aviso(sofia, 'b', 10);
    await aviso(ana, 'c', 5);
    const items = await listInbox(db, sofia);
    expect(items.map((i) => i.title)).toEqual(['Aviso b', 'Aviso a']);
    expect(items[0]).toMatchObject({ kind: 'pausa_aceptada', href: '/mis-clases', body: '', read: false });
  });

  it('cuenta los que no ha visto', async () => {
    const a = await aviso(sofia, 'a', 30);
    await aviso(sofia, 'b', 10);
    expect(await unreadCount(db, sofia)).toBe(2);
    await markRead(db, sofia, a, NOW);
    expect(await unreadCount(db, sofia)).toBe(1);
    expect((await listInbox(db, sofia)).find((i) => i.id === a)?.read).toBe(true);
  });

  it('marcar uno ajeno o un id raro no hace nada', async () => {
    const deAna = await aviso(ana, 'c', 5);
    await markRead(db, sofia, deAna, NOW);
    await markRead(db, sofia, 'no-es-un-id', NOW);
    expect(await unreadCount(db, ana)).toBe(1);
  });

  it('«todo leído» marca solo los suyos y dice cuántos', async () => {
    await aviso(sofia, 'a', 30);
    await aviso(sofia, 'b', 10);
    await aviso(ana, 'c', 5);
    expect(await markAllRead(db, sofia, NOW)).toBe(2);
    expect(await markAllRead(db, sofia, NOW)).toBe(0);
    expect(await unreadCount(db, sofia)).toBe(0);
    expect(await unreadCount(db, ana)).toBe(1);
  });

  it('trae hasta el límite', async () => {
    for (let i = 0; i < 5; i++) await aviso(sofia, `k${i}`, i);
    expect(await listInbox(db, sofia, 3)).toHaveLength(3);
  });
});
