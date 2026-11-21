import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { approverIds, closeNotifications, countUnread, listNotifications, markAllRead, markRead, notificationHref, notifyUsers } from '@/lib/notifications/service';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('avisos', () => {
  it('se crean, se cuentan y se marcan como leídos', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    await notifyUsers(db, [a.id, b.id], { message: 'Gaby pidió cambiar la bio', href: '/panel/equipo/solicitudes/1', refId: 'r1' });
    expect(await countUnread(db, a.id)).toBe(1);
    const [n] = await listNotifications(db, a.id);
    expect(n).toMatchObject({ message: 'Gaby pidió cambiar la bio', href: '/panel/equipo/solicitudes/1', readAt: null });

    expect(await markRead(db, a.id, n.id)).toBe('/panel/equipo/solicitudes/1');
    expect(await countUnread(db, a.id)).toBe(0);
    expect(await countUnread(db, b.id)).toBe(1);
  });

  it('nadie abre los avisos de otra persona', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db);
    await notifyUsers(db, [a.id], { message: 'Hola', href: '/panel' });
    const [n] = await listNotifications(db, a.id);
    expect(await markRead(db, b.id, n.id)).toBeNull();
    expect(await countUnread(db, a.id)).toBe(1);
    // Un id raro no llega a Postgres; uno ya leído sigue llevando a su lugar.
    expect(await markRead(db, a.id, 'no-es-un-id')).toBeNull();
    expect(await markRead(db, a.id, n.id)).toBe('/panel');
    expect(await markRead(db, a.id, n.id)).toBe('/panel');
  });

  it('en "Ver como" se sabe a dónde lleva sin marcarlo', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db);
    await notifyUsers(db, [a.id], { message: 'Hola', href: '/panel/equipo' });
    const [n] = await listNotifications(db, a.id);
    expect(await notificationHref(db, a.id, n.id)).toBe('/panel/equipo');
    expect(await countUnread(db, a.id)).toBe(1);
    expect(await notificationHref(db, b.id, n.id)).toBeNull();
    expect(await notificationHref(db, a.id, 'no-es-un-id')).toBeNull();
  });

  it('cerrar por referencia los marca leídos para todas', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db);
    await notifyUsers(db, [a.id, b.id], { message: 'Uno', href: '/panel', refId: 'r1' });
    await notifyUsers(db, [a.id], { message: 'Otro', href: '/panel', refId: 'r2' });
    await closeNotifications(db, 'r1');
    expect(await countUnread(db, a.id)).toBe(1);
    expect(await countUnread(db, b.id)).toBe(0);
    await markAllRead(db, a.id);
    expect(await countUnread(db, a.id)).toBe(0);
  });

  it('quien aprueba: activas, con permiso, sin contar a quien pidió', async () => {
    const x = await makeMember(db, { name: 'Ximena' });
    await makeMember(db, { name: 'Valeria', active: false });
    const both = await makeMember(db, { name: 'Andrea', role: 'coach', permissions: ['perfil.proponer', 'perfil.aprobar'] });
    await makeMember(db, { name: 'Gaby', role: 'coach' });
    expect((await approverIds(db, both.id)).sort()).toEqual([x.id]);
    expect((await approverIds(db)).sort()).toEqual([x.id, both.id].sort());
  });

  it('el href siempre es del panel', async () => {
    const a = await makeMember(db);
    await expect(notifyUsers(db, [a.id], { message: 'x', href: 'https://otro.sitio' })).rejects.toThrow();
    await expect(notifyUsers(db, [a.id], { message: 'x', href: '/panelfalso' })).rejects.toThrow();
  });
});

describe('avisos: quién los originó', () => {
  it('el aviso trae el nombre y la foto de quien lo originó; sin autor, no', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const gaby = await makeMember(db, { name: 'Gaby', role: 'coach' });
    await notifyUsers(db, [a.id], { message: 'Gaby pidió cambiar su bio', href: '/panel/equipo/solicitudes/x', actorId: gaby.id });
    await notifyUsers(db, [a.id], { message: 'Se cerró', href: '/panel' });
    const lista = await listNotifications(db, a.id, 10);
    const conAutor = lista.find((n) => n.message.startsWith('Gaby'))!;
    const sinAutor = lista.find((n) => n.message === 'Se cerró')!;
    expect(conAutor.actor).toEqual({ name: 'Gaby', photoKey: null });
    expect(sinAutor.actor).toBeNull();
  });

  it('si lo originó Soporte, sale sin autor', async () => {
    const a = await makeMember(db);
    const s = await makeMember(db, { support: true });
    await notifyUsers(db, [a.id], { message: 'x', href: '/panel', actorId: s.id });
    expect((await listNotifications(db, a.id, 10))[0].actor).toBeNull();
  });
});
