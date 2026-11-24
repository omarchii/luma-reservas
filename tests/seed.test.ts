import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, gallerySlot, publication, setting, teamMember } from '@/db/schema';
import { SEED_GALLERY, SEED_SETTINGS, SEED_TEAM } from '@/lib/content/seed-data';
import { seedContent } from '@/lib/content/seed';
import { listGallery } from '@/lib/gallery/service';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { SETTING_SCHEMAS, type SettingKey } from '@/lib/settings/schemas';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { teamInput } from '@/lib/team/schemas';
import { listTeam } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('datos de la web', () => {
  it('pasan los esquemas y los límites de texto sin cambiar', () => {
    for (const [k, v] of Object.entries(SEED_SETTINGS)) {
      const r = SETTING_SCHEMAS[k as SettingKey].safeParse(v);
      expect(r.success, k).toBe(true);
      // Ya vienen como los deja el esquema: lo guardado es igual a lo escrito aquí.
      expect(r.data, k).toEqual(v);
    }
    for (const t of SEED_TEAM) expect(teamInput.safeParse({ ...t, photoId: null }).success, t.name).toBe(true);
    expect(SEED_TEAM.map((t) => t.name)).toEqual(['Ximena', 'Valeria', 'Angelia', 'Mary Tere', 'Gaby', 'Vero', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan']);
    expect(SEED_GALLERY.map((g) => g.slot)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
});

describe('seedContent', () => {
  it('carga ajustes, equipo y textos de galería', async () => {
    await seedContent(db);
    expect((await getSetting(db, 'contacto'))?.value.telefono).toBe('+52 998 407 8307');
    const team = await listTeam(db, memoryStorage());
    expect(team).toHaveLength(8);
    expect(team[0]).toMatchObject({ name: 'Ximena', kind: 'fundadora', sortOrder: 1, visible: true, photoId: null });
    expect(team[7]).toMatchObject({ name: 'Andrea Silva Tappan', kind: 'instructora', sortOrder: 8 });
    const g = await listGallery(db, memoryStorage());
    expect(g.find((s) => s.slot === 1)!.alt).toBe('Arcos y diseño interior del estudio LÜMA');
  });

  it('no repite ni pisa lo que ya cambió la dueña', async () => {
    await seedContent(db);
    const duena = await makeMember(db);
    await saveSetting(db, duena, 'contacto', { ...SEED_SETTINGS.contacto, telefono: '998 111 2222' }, { expectedVersion: 1 });
    await seedContent(db);
    expect((await getSetting(db, 'contacto'))?.value.telefono).toBe('+52 998 111 2222');
    expect(await db.select().from(teamMember)).toHaveLength(8);
    expect(await db.select().from(setting)).toHaveLength(5);
    expect(await db.select().from(gallerySlot)).toHaveLength(0);
  });

  it('db:seed se puede correr muchas veces seguidas sin fallar ni duplicar', async () => {
    for (let i = 0; i < 3; i++) {
      await syncCatalog(db);
      await seedContent(db);
    }
    expect(await db.select().from(publication)).toHaveLength(1);
    expect((await db.select().from(teamMember)).length).toBe(SEED_TEAM.length);
  });

  it('anota en la bitácora solo lo que de verdad cargó', async () => {
    await db.insert(setting).values({ key: 'redes', value: SEED_SETTINGS.redes });
    await seedContent(db);
    await seedContent(db);
    const audits = await db.select().from(auditLog).where(eq(auditLog.action, 'contenido.cargar'));
    expect(audits.map((a) => [a.entity, a.summary])).toEqual(
      expect.arrayContaining([
        ['estudio', 'Se cargaron los datos del estudio que mostraba la página (contacto, dirección, horario de atención y reservas)'],
        ['equipo', 'Se cargó el equipo que mostraba la página'],
      ]),
    );
    expect(audits).toHaveLength(2);
  });
});
