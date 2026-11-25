import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { SEED_TEAM } from '@/lib/content/seed-data';
import { syncCatalog } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { buildPublicSite } from '@/lib/publish/site';
import { removeTeamMember, setTeamMemberVisible } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

describe('buildPublicSite', () => {
  it('trae los datos del estudio, el equipo visible en su orden y los 3 espacios de la galería', async () => {
    const site = await buildPublicSite(db);
    expect(site.formato).toBe(1);
    expect(site.estudio.contacto.telefono).toBe('+52 998 407 8307');
    expect(site.estudio.horario.renglones[0]).toEqual({ dias: 'Lunes a Sábado', horas: '6AM - 11AM · 5PM - 10PM', semana: [0, 1, 2, 3, 4, 5], turnos: [['06:00', '11:00'], ['17:00', '22:00']] });
    expect(site.equipo.map((m) => m.name)).toEqual(SEED_TEAM.map((t) => t.name));
    expect(site.galeria).toHaveLength(13);
    expect(site.galeria.filter((g) => g.slot <= 3).map((g) => [g.slot, g.alt, g.photo])).toEqual([
      [1, 'Arcos y diseño interior del estudio LÜMA', null],
      [2, 'Grupo de alumnas en el estudio LÜMA Pilates', null],
      [3, 'Reformers en el estudio LÜMA Pilates', null],
    ]);
  });

  it('no trae a quien está oculta ni datos privados', async () => {
    const duena = await makeMember(db);
    const [vero] = await db.select().from(teamMember).where(eq(teamMember.name, 'Vero'));
    await setTeamMemberVisible(db, duena, vero.id, false);
    const site = await buildPublicSite(db);
    expect(site.equipo.some((m) => m.name === 'Vero')).toBe(false);
    expect(Object.keys(site.equipo[0]).sort()).toEqual(['bio', 'certification', 'id', 'kind', 'name', 'photo', 'role']);
  });

  it('no trae a quien se quitó del equipo', async () => {
    const duena = await makeMember(db);
    const [vero] = await db.select().from(teamMember).where(eq(teamMember.name, 'Vero'));
    await removeTeamMember(db, duena, vero.id, { expectedVersion: vero.version });
    const site = await buildPublicSite(db);
    expect(site.equipo.some((m) => m.name === 'Vero')).toBe(false);
  });

  it('guarda la foto por su clave del almacén y sus medidas', async () => {
    const img = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'equipo', 'center', null);
    await db.update(teamMember).set({ photoId: p.id }).where(eq(teamMember.name, 'Gaby'));
    const gaby = (await buildPublicSite(db)).equipo.find((m) => m.name === 'Gaby')!;
    expect(gaby.photo).toEqual({ id: p.id, smallKey: `${p.id}-sm.webp`, largeKey: `${p.id}-lg.webp`, width: p.width, height: p.height });
  });
});
