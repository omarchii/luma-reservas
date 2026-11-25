import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { publication } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import type { Publisher } from '@/lib/publish/providers';
import { PRIVATE_SETTING_KEYS, PUBLIC_SETTING_KEYS, publicSiteFor } from '@/lib/publish/public';
import { startPublication } from '@/lib/publish/service';
import { SETTING_KEYS } from '@/lib/settings/schemas';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = { url: (k: string) => `/fotos/${k}` };
const publisher: Publisher = { dispatch: async () => ({ runId: null }), check: async () => ({ state: 'running' }), tokenExpiration: async () => null };
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});
async function telefono(actor: Awaited<ReturnType<typeof makeMember>>, v: string) {
  const rec = (await getSetting(db, 'contacto'))!;
  await saveSetting(db, actor, 'contacto', { ...rec.value, telefono: v }, { expectedVersion: rec.version });
}

describe('publicSiteFor', () => {
  it('sin número entrega la última publicación lista, sin datos privados', async () => {
    const site = (await publicSiteFor(db, storage, 'http://localhost:3000', null))!;
    expect(site.formato).toBe(1);
    expect(site.publicacion.numero).toBe(1);
    expect(site.estudio.contacto.telefono).toBe('+52 998 407 8307');
    expect(site.equipo[0]).toEqual({ name: 'Ximena', role: 'Co-Fundadora', certification: 'Barista UMAMI', bio: '', kind: 'fundadora', photo: null });
    // La web de antes exige justo 3; los demás lugares van aparte.
    expect(site.galeria.map((g) => g.slot)).toEqual([1, 2, 3]);
    expect(site.fotos.map((g) => g.slot).sort((a, b) => a - b)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  it('la puerta solo entrega la lista permitida de datos del estudio', async () => {
    const site = await publicSiteFor(db, storage, 'http://x', null);
    expect(Object.keys(site!.estudio).sort()).toEqual([...PUBLIC_SETTING_KEYS].sort());
  });

  it('cada grupo de ajustes está en una de las dos listas', () => {
    // Al agregar un grupo nuevo, esta prueba falla hasta decidir si es público. Así nada privado sale por olvido.
    expect([...PUBLIC_SETTING_KEYS, ...PRIVATE_SETTING_KEYS].sort()).toEqual([...SETTING_KEYS].sort());
  });

  it('con número entrega esa copia congelada, aunque haya ediciones después', async () => {
    const duena = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const { numero } = await startPublication(db, duena, publisher);
    await telefono(duena, '+52 998 407 8399');
    expect((await publicSiteFor(db, storage, 'http://x', numero))!.estudio.contacto.telefono).toBe('+52 998 407 8310');
    // Mientras no termine, la de "sin número" sigue siendo la anterior.
    expect((await publicSiteFor(db, storage, 'http://x', null))!.publicacion.numero).toBe(1);
  });

  it('una publicación que falló o no existe no se entrega', async () => {
    const [{ numero }] = await db.insert(publication).values({ status: 'fallo', snapshot: {} }).returning();
    expect(await publicSiteFor(db, storage, 'http://x', numero)).toBeNull();
    expect(await publicSiteFor(db, storage, 'http://x', 999)).toBeNull();
  });

  it('las fotos van con dirección completa', async () => {
    const [p] = await db.select().from(publication);
    const snap = p.snapshot as { equipo: { photo: unknown }[] };
    snap.equipo[0].photo = { id: 'x', smallKey: 'x-sm.webp', largeKey: 'x-lg.webp', width: 720, height: 960 };
    await db.update(publication).set({ snapshot: snap });
    const site = (await publicSiteFor(db, storage, 'http://localhost:3000', null))!;
    expect(site.equipo[0].photo).toEqual({ small: 'http://localhost:3000/fotos/x-sm.webp', large: 'http://localhost:3000/fotos/x-lg.webp', width: 720, height: 960 });
  });

  it('con número solo sale la que está publicando o la última lista', async () => {
    expect((await publicSiteFor(db, storage, 'http://x', 1))!.publicacion.numero).toBe(1);
    const [{ numero }] = await db.insert(publication).values({ status: 'lista', snapshot: (await db.select().from(publication))[0].snapshot, finishedAt: new Date() }).returning();
    expect(await publicSiteFor(db, storage, 'http://x', 1)).toBeNull();
    expect((await publicSiteFor(db, storage, 'http://x', numero))!.publicacion.numero).toBe(numero);
  });

  it('el formato sale de la copia', async () => {
    const [p] = await db.select().from(publication);
    await db.update(publication).set({ snapshot: { ...(p.snapshot as object), formato: 1 } });
    expect((await publicSiteFor(db, storage, 'http://x', null))!.formato).toBe(1);
  });
});
