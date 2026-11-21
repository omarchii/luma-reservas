import { desc, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication, user } from '@/db/schema';
import { shownName } from '@/lib/audit';

export async function listPublications(db: DbOrTx, limit: number) {
  const rows = await db
    .select({ numero: publication.numero, status: publication.status, startedAt: publication.startedAt, finishedAt: publication.finishedAt, byName: shownName })
    .from(publication)
    .leftJoin(user, eq(user.id, publication.requestedBy))
    .orderBy(desc(publication.numero))
    .limit(limit);
  return rows.map((r) => ({ ...r, byName: r.byName ?? null }));
}
