import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { studentNotification, waitlistEntry } from '@/db/schema';
import { abrirBandeja, listInbox, markAllRead, markRead, marcarVistos, unreadCount } from '@/lib/avisos/bandeja';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

let db: Db;
let studio: Studio;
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
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  ana = await makeStudent(db, 'Ana');
  await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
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

describe('abrir la bandeja', () => {
  it('trae la lista como está, sin cambiar nada', async () => {
    await aviso(sofia, 'a', 30);
    await aviso(sofia, 'b', 10);
    const vista = await abrirBandeja(db, sofia, NOW);
    expect(vista.items.map((i) => [i.title, i.read])).toEqual([['Aviso b', false], ['Aviso a', false]]);
    expect(vista.nuevos).toBe(2);
    expect(await unreadCount(db, sofia)).toBe(2);
  });

  it('marcar vistos deja vistos solo los que enseñó: uno que llega en medio sigue nuevo', async () => {
    await aviso(sofia, 'a', 30);
    const vista = await abrirBandeja(db, sofia, NOW);
    await aviso(sofia, 'llegó en medio', 1);
    await marcarVistos(db, sofia, vista, NOW);
    expect(await unreadCount(db, sofia)).toBe(1);
    const otra = await abrirBandeja(db, sofia, NOW);
    expect(otra.items.filter((i) => !i.read).map((i) => i.title)).toEqual(['Aviso llegó en medio']);
  });

  it('con la lista llena (50), también deja vistos los de más abajo, que no caben', async () => {
    for (let i = 0; i < 51; i++) await aviso(sofia, `n${i}`, 60 + i);
    const vista = await abrirBandeja(db, sofia, NOW);
    expect(vista.items).toHaveLength(50);
    // El mismo número que la campana: también cuenta el que no cabe.
    expect(vista.nuevos).toBe(51);
    await marcarVistos(db, sofia, vista, NOW);
    expect(await unreadCount(db, sofia)).toBe(0);
  });

  it('con la lista llena, «nuevos» no cuenta los ya vistos de más abajo ni los de otra alumna', async () => {
    const viejos: string[] = [];
    for (let i = 0; i < 53; i++) viejos.push(await aviso(sofia, `v${i}`, 60 + i));
    await aviso(ana, 'de-ana', 500);
    await markRead(db, sofia, viejos[52], NOW); // el último, que no cabe
    await markRead(db, sofia, viejos[0], NOW); // el primero, que sí
    const vista = await abrirBandeja(db, sofia, NOW);
    expect(vista.nuevos).toBe(51);
    expect(vista.nuevos).toBe(await unreadCount(db, sofia));
  });

  it('con la lista llena y todos a la misma hora, también deja vistos los que no caben', async () => {
    const igual = new Date(NOW.getTime() - 60 * 60_000);
    await db.insert(studentNotification).values(
      Array.from({ length: 55 }, (_, i) => ({ studentId: sofia, kind: 'meta', title: `Empate ${i}`, href: '/', dedupeKey: `empate:${i}`, createdAt: igual })),
    );
    const vista = await abrirBandeja(db, sofia, NOW);
    expect(vista.items).toHaveLength(50);
    expect(vista.nuevos).toBe(55);
    await marcarVistos(db, sofia, vista, NOW);
    expect(await unreadCount(db, sofia)).toBe(0);
  });

  it('un «Se liberó tu lugar» de hace más de 24 h no trae hasta cuándo (ni se consulta)', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const antes = new Date(NOW.getTime() - 25 * 60 * 60_000);
    // Una oferta «en pie» imposible (la oferta dura a lo más 240 min): sin el filtro, saldría su hora.
    await db.update(waitlistEntry).set({ status: 'ofrecida', offeredAt: antes, offerExpiresAt: at('2026-11-23', '11:30') }).where(eq(waitlistEntry.id, entryId));
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: `/clase/${cls}`, dedupeKey: `liberado:${entryId}:${antes.getTime()}`, createdAt: antes });
    expect((await abrirBandeja(db, sofia, NOW)).items[0].ofertaHasta).toBeNull();
  });

  it('«Se liberó tu lugar» trae hasta cuándo mientras la oferta siga en pie, vista o no', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await fillClass(db, cls, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const vence = at('2026-11-23', '11:30'); // NOW es 11:00 en Cancún: le quedan 30 min
    await db.update(waitlistEntry).set({ status: 'ofrecida', offeredAt: NOW, offerExpiresAt: vence }).where(eq(waitlistEntry.id, entryId));
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'lugar_liberado', title: 'Se liberó tu lugar', href: `/clase/${cls}`, dedupeKey: `liberado:${entryId}:${NOW.getTime()}`, createdAt: NOW });
    const vista = await abrirBandeja(db, sofia, NOW);
    expect(vista.items[0].ofertaHasta).toEqual(vence);
    await marcarVistos(db, sofia, vista, NOW);
    expect((await abrirBandeja(db, sofia, NOW)).items[0].ofertaHasta).toEqual(vence);
    await db.update(waitlistEntry).set({ status: 'aceptada' }).where(eq(waitlistEntry.id, entryId));
    expect((await abrirBandeja(db, sofia, NOW)).items[0].ofertaHasta).toBeNull();
  });
});
