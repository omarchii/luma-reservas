import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { publication } from '@/db/schema';
import { listPublications } from '@/lib/publish/history';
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
    expect(h.map((p) => [p.status, p.byName])).toEqual([['fallo', a.name], ['lista', null]]);
    expect(h.map((p) => p.numero)).toEqual([p2.numero, p1.numero]);
  });

  it('una publicación de Soporte sale sin nombre', async () => {
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    await db.insert(publication).values({ status: 'lista', snapshot: {}, requestedBy: soporte.id, startedAt: new Date('2026-11-18T10:00:00Z'), finishedAt: new Date('2026-11-18T10:01:00Z') });
    expect((await listPublications(db, 10)).map((p) => p.byName)).toEqual([null]);
  });
});
