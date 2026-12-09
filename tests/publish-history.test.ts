import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { publication } from '@/db/schema';
import { diffSite } from '@/lib/publish/diff';
import { contarCambios, listPublications } from '@/lib/publish/history';
import { publicationByText, publicationCountText } from '@/lib/publish/messages';
import { syncCatalog } from '@/lib/permissions/service';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import type { SiteMember, SitePhoto, SiteSnapshot } from '@/lib/publish/site';
import { createTestDb, makeMember } from './helpers/db';

// Las mismas fábricas de tests/publish-diff.test.ts.
const foto = (id: string): SitePhoto => ({ id, smallKey: `${id}-sm.webp`, largeKey: `${id}-lg.webp`, width: 1536, height: 2048 });
const persona = (id: string, name: string, extra: Partial<SiteMember> = {}): SiteMember => ({
  id,
  name,
  role: 'Instructora',
  certification: 'Pilates Reformer',
  bio: 'Da clases con calma.',
  kind: 'instructora',
  photo: foto(`f-${id}`),
  ...extra,
});
function base(): SiteSnapshot {
  return {
    formato: 1,
    estudio: structuredClone(SEED_SETTINGS) as SiteSnapshot['estudio'],
    equipo: [persona('a', 'Gaby'), persona('b', 'Vero'), persona('c', 'Mary Tere')],
    galeria: [1, 2, 3].map((slot) => ({ slot, alt: `Foto ${slot}`, photo: foto(`g${slot}`) })),
  };
}

let db: Db;
beforeEach(async () => { db = await createTestDb(); await syncCatalog(db); });

describe('listPublications', () => {
  it('lista de la más nueva a la más vieja con quién y cómo terminó', async () => {
    const a = await makeMember(db);
    const [p1] = await db.insert(publication).values({ status: 'lista', snapshot: {}, requestedBy: null, startedAt: new Date('2026-11-18T10:00:00Z'), finishedAt: new Date('2026-11-18T10:01:00Z') }).returning({ numero: publication.numero });
    const [p2] = await db.insert(publication).values({ status: 'fallo', snapshot: {}, requestedBy: a.id, startedAt: new Date('2026-11-19T10:00:00Z'), finishedAt: new Date('2026-11-19T10:01:00Z') }).returning({ numero: publication.numero });
    const h = await listPublications(db, 10);
    expect(h.map((p) => [p.status, p.byName, p.startup])).toEqual([['fallo', a.name, false], ['lista', null, true]]);
    expect(h.map((p) => p.numero)).toEqual([p2.numero, p1.numero]);
  });

  it('una publicación de Soporte sale sin nombre', async () => {
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    await db.insert(publication).values({ status: 'lista', snapshot: {}, requestedBy: soporte.id, startedAt: new Date('2026-11-18T10:00:00Z'), finishedAt: new Date('2026-11-18T10:01:00Z') });
    const h = await listPublications(db, 10);
    expect(h.map((p) => [p.byName, p.startup])).toEqual([[null, false]]);
    // No es el arranque: firma LÜMA.
    expect(publicationByText(h[0])).toBe('LÜMA publicó');
  });

  it('dice quién publicó, o que fue el arranque', () => {
    expect(publicationByText({ byName: null, startup: true, status: 'lista' })).toBe('Publicación de arranque');
    expect(publicationByText({ byName: 'Ximena', startup: false, status: 'lista' })).toBe('Ximena publicó');
    expect(publicationByText({ byName: 'Ximena', startup: false, status: 'publicando' })).toBe('Ximena está publicando');
    expect(publicationByText({ byName: null, startup: false, status: 'publicando' })).toBe('LÜMA está publicando');
  });
});

describe('contarCambios', () => {
  it('cada publicación contra la lista anterior; la que falló no mueve la base; el arranque sin número', () => {
    const a = base();
    const b = structuredClone(a);
    b.equipo[0].bio = 'Otra presentación';
    const c = structuredClone(b);
    c.equipo[1].bio = 'Otra más';
    c.equipo[2].bio = 'Y otra';
    const n = contarCambios(
      [
        { numero: 4, status: 'lista', snapshot: c, startup: false },
        { numero: 3, status: 'fallo', snapshot: c, startup: false },
        { numero: 2, status: 'lista', snapshot: b, startup: false },
        { numero: 1, status: 'lista', snapshot: a, startup: true },
      ],
      null,
    );
    expect(diffSite(a, b).length).toBeGreaterThan(0);
    expect(n.get(1)).toBeNull();
    expect(n.get(2)).toBe(diffSite(a, b).length);
    expect(n.get(3)).toBe(diffSite(b, c).length);
    expect(n.get(4)).toBe(diffSite(b, c).length);
  });
  it('la más vieja de la lista se compara con la lista de antes (base); sin copia que comparar, sin número', () => {
    const a = base();
    const b = structuredClone(a);
    b.equipo[0].bio = 'Otra presentación';
    expect(contarCambios([{ numero: 9, status: 'lista', snapshot: b, startup: false }], a).get(9)).toBe(diffSite(a, b).length);
    expect(contarCambios([{ numero: 7, status: 'lista', snapshot: {}, startup: false }], a).get(7)).toBeNull();
    expect(contarCambios([{ numero: 8, status: 'lista', snapshot: b, startup: false }], null).get(8)).toBeNull();
  });
});

describe('listPublications cuenta los cambios', () => {
  it('trae cuántos cambios llevó cada una, comparada con la lista de antes (también la que quedó fuera del límite)', async () => {
    const a = base();
    const b = structuredClone(a);
    b.equipo[0].bio = 'Otra presentación';
    const at = (d: string) => new Date(`2026-11-${d}T10:00:00Z`);
    await db.insert(publication).values({ status: 'lista', snapshot: a, requestedBy: null, startedAt: at('10'), finishedAt: at('10') });
    const yo = await makeMember(db);
    await db.insert(publication).values({ status: 'lista', snapshot: b, requestedBy: yo.id, startedAt: at('11'), finishedAt: at('11') });
    const h = await listPublications(db, 1);
    expect(h.map((p) => p.cambios)).toEqual([diffSite(a, b).length]);
    expect(h[0]).not.toHaveProperty('snapshot');
  });
});

describe('publicationCountText', () => {
  it('«4 cambios», «1 cambio»; el arranque y la que sale lo dicen con palabras; sin número, nada', () => {
    expect(publicationCountText({ startup: false, status: 'lista', cambios: 4 })).toBe('4 cambios');
    expect(publicationCountText({ startup: false, status: 'fallo', cambios: 1 })).toBe('1 cambio');
    expect(publicationCountText({ startup: true, status: 'lista', cambios: null })).toBe('Publicación de arranque');
    expect(publicationCountText({ startup: false, status: 'publicando', cambios: 2 })).toBe('Publicando…');
    expect(publicationCountText({ startup: false, status: 'lista', cambios: null })).toBeNull();
  });
});
