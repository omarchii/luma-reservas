// tests/pg/puestos-nota-todas.pg.test.ts
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { systemState, userPermission } from '@/db/schema';
import { REPARTO_NOTA_TODAS, repartirNotaTodas } from '@/lib/permissions/reparto';
import { syncCatalog } from '@/lib/permissions/service';
import { makeMember } from '../helpers/db';
import { startRealPostgres, type RealPostgres } from './helpers';
import { overlapTools } from './overlap';

let ctx: RealPostgres;
const { overlap } = overlapTools(() => ctx);
beforeAll(async () => {
  ctx = await startRealPostgres();
  await syncCatalog(ctx.db);
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

describe('«Escribir la nota en todas las clases» con Postgres real', () => {
  it('dos release a la vez: se reparte una sola vez y queda un solo estado', async () => {
    const g = await makeMember(ctx.db, { name: 'Ximena', role: 'duena', permissions: ['clases.nota'] });
    const r = await overlap(
      (tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:permisos.reparto'))`),
      [() => repartirNotaTodas(ctx.db), () => repartirNotaTodas(ctx.newDb())],
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value : -1)).sort()).toEqual([0, 1]);
    const filas = await ctx.db.select({ id: userPermission.userId }).from(userPermission).where(eq(userPermission.permissionKey, 'clases.nota_todas'));
    expect(filas.map((f) => f.id)).toEqual([g.id]);
    expect(await ctx.db.select().from(systemState).where(eq(systemState.key, REPARTO_NOTA_TODAS))).toHaveLength(1);
  });
});
