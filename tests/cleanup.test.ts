import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { gallerySlot, notification, photo, profileChangeRequest, publication, teamMember } from '@/db/schema';
import { cleanupNotifications, cleanupPhotos, deletePhotoIfUnused, unusedPhotoCandidates } from '@/lib/maintenance/cleanup';
import { claimMaintenance, runMaintenanceIfDue } from '@/lib/maintenance/run';
import { recropPhoto, storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import type { Publisher } from '@/lib/publish/providers';
import { readState } from '@/lib/system-state';
import { createTestDb, makeMember } from './helpers/db';
import { tinyJpeg } from './helpers/images';

const mail = vi.hoisted(() => ({ sendEmail: vi.fn<(msg: unknown) => Promise<void>>(async () => {}) }));
vi.mock('@/lib/email', () => mail);

let db: Db;
let storage: ReturnType<typeof memoryStorage>;
const DAY = 24 * 60 * 60_000;

beforeEach(async () => {
  db = await createTestDb();
  storage = memoryStorage();
  mail.sendEmail.mockClear();
});

async function photoAt(daysAgo: number, purpose: 'equipo' | 'galeria_vertical' = 'equipo') {
  const p = await storePhoto(db, storage, await tinyJpeg(), purpose, 'center', null);
  await db.update(photo).set({ createdAt: new Date(Date.now() - daysAgo * DAY) }).where(eq(photo.id, p.id));
  return p.id;
}

async function member(photoId: string | null = null) {
  const [m] = await db.insert(teamMember).values({ name: 'A', role: 'R', kind: 'instructora', sortOrder: 1, photoId }).returning();
  return m.id;
}

describe('limpieza de fotos', () => {
  it('borra la foto que nada usa y tiene más de 24 horas, con sus archivos', async () => {
    await photoAt(2);
    expect(storage.files.size).toBe(3);
    expect(await cleanupPhotos(db, storage)).toBe(1);
    expect(await db.select().from(photo)).toHaveLength(0);
    expect(storage.files.size).toBe(0);
  });

  it('no borra una foto de menos de 24 horas (se puede estar guardando)', async () => {
    await photoAt(0);
    expect(await cleanupPhotos(db, storage)).toBe(0);
    expect(storage.files.size).toBe(3);
  });

  it('no borra la foto de una ficha, de la galería, de una solicitud ni de ninguna copia publicada', async () => {
    const enFicha = await photoAt(5);
    await member(enFicha);
    const enGaleria = await photoAt(5, 'galeria_vertical');
    await db.insert(gallerySlot).values({ slot: 1, photoId: enGaleria, alt: 'Sala' });
    const enSolicitud = await photoAt(5);
    await db.insert(profileChangeRequest).values({ teamMemberId: await member(), status: 'rechazada', photoId: enSolicitud });
    const enCopia = await photoAt(5);
    await db.insert(publication).values({ status: 'lista', snapshot: { equipo: [{ photo: { id: enCopia } }], galeria: [] }, finishedAt: new Date() });
    const enCopiaFallida = await photoAt(5, 'galeria_vertical');
    await db.insert(publication).values({ status: 'fallo', snapshot: { equipo: [], galeria: [{ slot: 1, photo: { id: enCopiaFallida } }] }, finishedAt: new Date() });
    const suelta = await photoAt(5);
    expect(await cleanupPhotos(db, storage)).toBe(1);
    expect((await db.select({ id: photo.id }).from(photo)).map((p) => p.id).sort()).toEqual(
      [enFicha, enGaleria, enSolicitud, enCopia, enCopiaFallida].sort(),
    );
    expect(storage.files.size).toBe(15);
    void suelta;
  });

  it('no borra la foto que tenía la ficha antes de una aprobación (para poder deshacerla)', async () => {
    const antes = await photoAt(5);
    const ahora = await photoAt(5);
    const before = { bio: 'B', certification: 'C', photoId: antes, version: 2, proposal: { bio: null, certification: null } };
    const memberId = await member(ahora);
    await db.update(teamMember).set({ version: 2 }).where(eq(teamMember.id, memberId));
    await db.insert(profileChangeRequest).values({ teamMemberId: memberId, status: 'aprobada', photoId: ahora, before, reviewedAt: new Date() });
    expect(await unusedPhotoCandidates(db)).toEqual([]);
    expect(await deletePhotoIfUnused(db, storage, antes)).toBe(false);
    // Si la solicitud ya no está aprobada (se deshizo y se pidió un ajuste), deja de contar.
    await db.update(profileChangeRequest).set({ status: 'rechazada' });
    expect(await unusedPhotoCandidates(db)).toEqual([antes]);
    expect(await deletePhotoIfUnused(db, storage, antes)).toBe(true);
  });

  it('suelta la foto de antes cuando la ficha cambió después de aprobar', async () => {
    const antes = await photoAt(5);
    const ahora = await photoAt(5);
    const before = { bio: 'B', certification: 'C', photoId: antes, version: 2, proposal: { bio: null, certification: null } };
    const memberId = await member(ahora);
    await db.update(teamMember).set({ version: 2 }).where(eq(teamMember.id, memberId));
    await db.insert(profileChangeRequest).values({ teamMemberId: memberId, status: 'aprobada', photoId: ahora, before, reviewedAt: new Date() });
    expect(await unusedPhotoCandidates(db)).toEqual([]);
    await db.update(teamMember).set({ version: 3 }).where(eq(teamMember.id, memberId));
    const original = (await db.select().from(photo).where(eq(photo.id, antes)))[0].originalKey;
    expect(original).toBeTruthy();
    expect(storage.files.has(original!)).toBe(true);
    expect(await cleanupPhotos(db, storage)).toBe(1);
    expect((await db.select({ id: photo.id }).from(photo).where(eq(photo.id, antes))).length).toBe(0);
    expect(storage.files.has(`${antes}-lg.webp`)).toBe(false);
    expect(storage.files.has(`${antes}-sm.webp`)).toBe(false);
    expect(storage.files.has(original!)).toBe(false);
  });

  it('suelta la foto de antes cuando una publicación buena empezó después de aprobar', async () => {
    const antes = await photoAt(5);
    const ahora = await photoAt(5);
    const before = { bio: 'B', certification: 'C', photoId: antes, version: 2, proposal: { bio: null, certification: null } };
    const memberId = await member(ahora);
    await db.update(teamMember).set({ version: 2 }).where(eq(teamMember.id, memberId));
    const reviewedAt = new Date(Date.now() - 2 * DAY);
    await db.insert(profileChangeRequest).values({ teamMemberId: memberId, status: 'aprobada', photoId: ahora, before, reviewedAt });
    // Una publicación anterior a la aprobación no cuenta.
    await db.insert(publication).values({ status: 'lista', snapshot: { equipo: [], galeria: [] }, startedAt: new Date(reviewedAt.getTime() - DAY), finishedAt: new Date() });
    expect(await unusedPhotoCandidates(db)).toEqual([]);
    await db.insert(publication).values({ status: 'lista', snapshot: { equipo: [{ id: memberId, photo: { id: ahora } }], galeria: [] }, startedAt: new Date(reviewedAt.getTime() + DAY), finishedAt: new Date() });
    expect(await unusedPhotoCandidates(db)).toEqual([antes]);
    expect(await cleanupPhotos(db, storage)).toBe(1);
  });

  it('con la ficha oculta, una publicación buena posterior no suelta la foto de antes', async () => {
    const antes = await photoAt(5);
    const ahora = await photoAt(5);
    const before = { bio: 'B', certification: 'C', photoId: antes, version: 2, proposal: { bio: null, certification: null } };
    const memberId = await member(ahora);
    await db.update(teamMember).set({ version: 2, visible: false }).where(eq(teamMember.id, memberId));
    const reviewedAt = new Date(Date.now() - 2 * DAY);
    await db.insert(profileChangeRequest).values({ teamMemberId: memberId, status: 'aprobada', photoId: ahora, before, reviewedAt });
    // La ficha oculta no sale en la copia: la publicación no la lleva y deshacer sigue siendo posible.
    await db.insert(publication).values({ status: 'lista', snapshot: { equipo: [], galeria: [] }, startedAt: new Date(reviewedAt.getTime() + DAY), finishedAt: new Date() });
    expect(await unusedPhotoCandidates(db)).toEqual([]);
    expect(await deletePhotoIfUnused(db, storage, antes)).toBe(false);
  });

  it('la original compartida por dos fotos (acomodar) se borra solo cuando ninguna la usa', async () => {
    // Sin catálogo de permisos en esta base: el permiso se le da solo en memoria.
    const duena = { ...(await makeMember(db, { permissions: [] })), permissions: new Set(['equipo.editar'] as const) };
    const a = await photoAt(3);
    const b = (await recropPhoto(db, duena, storage, { photoId: a, crop: { x: 0, y: 0, width: 600, height: 800 } })).id;
    const original = (await db.select().from(photo).where(eq(photo.id, a)))[0].originalKey!;
    expect(original).toBeTruthy();
    expect((await db.select().from(photo).where(eq(photo.id, b)))[0].originalKey).toBe(original);
    expect(await deletePhotoIfUnused(db, storage, a)).toBe(true);
    expect(storage.files.has(`${a}-lg.webp`)).toBe(false);
    expect(storage.files.has(original)).toBe(true);
    expect(await deletePhotoIfUnused(db, storage, b)).toBe(true);
    expect(storage.files.has(original)).toBe(false);
    expect(storage.files.size).toBe(0);
  });

  it('si no se puede borrar el archivo, la fila se queda para el siguiente intento', async () => {
    const id = await photoAt(3);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const broken = { delete: async () => Promise.reject(new Error('sin red')) };
      expect(await cleanupPhotos(db, broken)).toBe(0);
    } finally {
      spy.mockRestore();
    }
    expect((await db.select().from(photo)).map((p) => p.id)).toEqual([id]);
  });
});

describe('limpieza de fotos: alguien la usa entre medio', () => {
  it('si se conecta a una ficha después de la primera lectura, no se borra', async () => {
    const id = await photoAt(3);
    expect(await unusedPhotoCandidates(db)).toEqual([id]);
    await member(id);
    expect(await deletePhotoIfUnused(db, storage, id)).toBe(false);
    expect((await db.select().from(photo)).map((p) => p.id)).toEqual([id]);
    expect(storage.files.size).toBe(3);
  });

  it('si entra en una copia publicada entre medio, tampoco', async () => {
    const id = await photoAt(3);
    expect(await unusedPhotoCandidates(db)).toEqual([id]);
    await db.insert(publication).values({ status: 'publicando', snapshot: { equipo: [{ photo: { id } }], galeria: [] } });
    expect(await deletePhotoIfUnused(db, storage, id)).toBe(false);
    expect(await db.select().from(photo)).toHaveLength(1);
  });
});

describe('limpieza de avisos', () => {
  it('borra los de más de 180 días, leídos o no', async () => {
    const u = await makeMember(db, { permissions: [] });
    await db.insert(notification).values([
      { userId: u.id, message: 'viejo', href: '/panel', createdAt: new Date(Date.now() - 181 * DAY) },
      { userId: u.id, message: 'viejo leído', href: '/panel', readAt: new Date(), createdAt: new Date(Date.now() - 200 * DAY) },
      { userId: u.id, message: 'nuevo', href: '/panel' },
    ]);
    expect(await cleanupNotifications(db)).toBe(2);
    expect((await db.select().from(notification)).map((n) => n.message)).toEqual(['nuevo']);
  });
});

describe('corrida diaria', () => {
  const publisher = (exp: Date | null) => ({ tokenExpiration: vi.fn(async () => exp) }) as unknown as Publisher;
  const log = () => vi.spyOn(console, 'log').mockImplementation(() => {});

  it('no corre dos veces el mismo día', async () => {
    const spy = log();
    try {
      const now = new Date();
      await photoAt(2);
      expect(await runMaintenanceIfDue({ db, storage, publisher: publisher(null), now })).toBe(true);
      expect(await db.select().from(photo)).toHaveLength(0);
      await photoAt(2);
      expect(await runMaintenanceIfDue({ db, storage, publisher: publisher(null), now: new Date(now.getTime() + 2 * 60 * 60_000) })).toBe(false);
      expect(await db.select().from(photo)).toHaveLength(1);
      expect(await runMaintenanceIfDue({ db, storage, publisher: publisher(null), now: new Date(now.getTime() + DAY + 1000) })).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it('dos procesos a la vez: solo uno marca el día', async () => {
    const now = new Date();
    const got = await Promise.all([claimMaintenance(db, now), claimMaintenance(db, now), claimMaintenance(db, new Date(now.getTime() + 1000))]);
    expect(got.filter(Boolean)).toHaveLength(1);
    expect(await claimMaintenance(db, new Date(now.getTime() + DAY - 2000))).toBe(false);
    expect(await claimMaintenance(db, new Date(now.getTime() + DAY + 1000))).toBe(true);
    const spy = log();
    try {
      const later = new Date(now.getTime() + 3 * DAY);
      const runs = await Promise.all([1, 2].map(() => runMaintenanceIfDue({ db, storage, publisher: publisher(null), now: later })));
      expect(runs.filter(Boolean)).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('cuando faltan 20 días para que venza el token, le escribe al desarrollador una vez por semana', async () => {
    const spy = log();
    try {
      const now = new Date('2026-11-18T12:00:00Z');
      const exp = new Date(now.getTime() + 20 * DAY);
      await runMaintenanceIfDue({ db, storage, publisher: publisher(exp), developerEmail: 'dev@prueba.mx', repo: 'dueno/luma-web', now });
      expect(mail.sendEmail).toHaveBeenCalledTimes(1);
      const msg = mail.sendEmail.mock.calls[0][0] as { to: string; subject: string; text: string };
      expect(msg.to).toBe('dev@prueba.mx');
      expect(msg.subject).toBe('El botón Publicar de LÜMA deja de funcionar pronto');
      expect(msg.text).toContain('dueno/luma-web');
      expect(await readState<string>(db, 'github.token_vence')).toBe(exp.toISOString());
      expect(await readState<string>(db, 'github.token_aviso')).toBe(now.toISOString());
      // Al día siguiente ya no, a la semana sí.
      await runMaintenanceIfDue({ db, storage, publisher: publisher(exp), developerEmail: 'dev@prueba.mx', now: new Date(now.getTime() + DAY) });
      expect(mail.sendEmail).toHaveBeenCalledTimes(1);
      await runMaintenanceIfDue({ db, storage, publisher: publisher(exp), developerEmail: 'dev@prueba.mx', now: new Date(now.getTime() + 7 * DAY) });
      expect(mail.sendEmail).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });

  it('sin correo del desarrollador no manda nada', async () => {
    const spy = log();
    try {
      const now = new Date();
      await runMaintenanceIfDue({ db, storage, publisher: publisher(new Date(now.getTime() + 5 * DAY)), now });
      expect(mail.sendEmail).not.toHaveBeenCalled();
      expect(await readState(db, 'github.token_aviso')).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it('si GitHub no responde, usa la fecha que ya tenía y la limpieza sigue', async () => {
    const spy = log();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const now = new Date('2026-11-18T12:00:00Z');
      const exp = new Date(now.getTime() + 10 * DAY);
      await runMaintenanceIfDue({ db, storage, publisher: publisher(exp), now });
      const failing = { tokenExpiration: async () => Promise.reject(new Error('caído')) } as unknown as Publisher;
      await runMaintenanceIfDue({ db, storage, publisher: failing, developerEmail: 'dev@prueba.mx', now: new Date(now.getTime() + DAY) });
      expect(mail.sendEmail).toHaveBeenCalledTimes(1);
      expect(await readState<string>(db, 'github.token_vence')).toBe(exp.toISOString());
    } finally {
      spy.mockRestore();
      err.mockRestore();
    }
  });
});
