import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { publication } from '@/db/schema';
import { listPublications } from '@/lib/publish/history';
import { publicationByText } from '@/lib/publish/messages';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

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
