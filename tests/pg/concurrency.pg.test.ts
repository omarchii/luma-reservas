import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publication, setting, teamMember, user, userPermission } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { SEED_TEAM } from '@/lib/content/seed-data';
import { setUserPermission, syncCatalog } from '@/lib/permissions/service';
import { simulatedPublisher } from '@/lib/publish/providers';
import { finishPublication, startPublication } from '@/lib/publish/service';
import { SETTING_KEYS } from '@/lib/settings/schemas';
import { createTeamMember } from '@/lib/team/service';
import { makeMember } from '../helpers/db';
import { startRealPostgres } from './helpers';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
  await syncCatalog(ctx.db);
  await seedContent(ctx.db);
});
afterAll(async () => ctx?.stop());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Obliga a que las operaciones se solapen de verdad: otra conexión toma el candado, se lanzan todas,
 * se espera a que cada una esté esperando ese candado en Postgres y solo entonces se suelta.
 */
async function overlapOnLock<T>(lockName: string, ops: (() => Promise<T>)[]) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let held!: () => void;
  const holding = new Promise<void>((r) => (held = r));
  const holder = ctx.newDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockName}))`);
    held();
    await gate;
  });
  await holding;
  const settled = Promise.allSettled(ops.map((op) => op()));
  try {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const r = await ctx.db.execute(sql`select count(*)::int as n from pg_locks where locktype = 'advisory' and not granted`);
      if ((r.rows[0] as { n: number }).n >= ops.length) break;
      if (Date.now() > deadline) throw new Error('Las operaciones no llegaron a esperar el candado');
      await sleep(25);
    }
  } finally {
    release();
    await holder;
  }
  return settled;
}

describe('con Postgres real', () => {
  it('dos db:seed a la vez dejan una sola publicación de arranque y no duplican datos', async () => {
    // Se parte de una base vacía para que los dos compitan de verdad.
    await ctx.db.delete(publication);
    await ctx.db.delete(teamMember);
    await ctx.db.delete(setting);
    const r = await overlapOnLock('luma:publicacion.arranque', [() => seedContent(ctx.db), () => seedContent(ctx.newDb())]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await ctx.db.select().from(publication)).toHaveLength(1);
    expect(await ctx.db.select().from(teamMember)).toHaveLength(SEED_TEAM.length);
    const keys = (await ctx.db.select({ k: setting.key }).from(setting)).map((x) => x.k);
    expect(keys.sort()).toEqual([...SETTING_KEYS].sort());
  });

  it('dos dueñas que se quitan a la vez el permiso de manejar cuentas: solo una lo logra y queda una titular', async () => {
    const a = await makeMember(ctx.db, { name: 'Dueña A' });
    const b = await makeMember(ctx.db, { name: 'Dueña B' });
    const holders = async () =>
      (
        await ctx.db
          .select({ id: userPermission.userId })
          .from(userPermission)
          .innerJoin(user, eq(user.id, userPermission.userId))
          .where(and(eq(userPermission.permissionKey, 'cuentas.gestionar'), eq(user.active, true)))
      )
        .map((x) => x.id)
        .sort();
    expect(await holders()).toEqual([a.id, b.id].sort());
    const r = await overlapOnLock('luma:cuentas.gestionar', [
      () => setUserPermission(ctx.db, a, b.id, 'cuentas.gestionar', false),
      () => setUserPermission(ctx.newDb(), b, a.id, 'cuentas.gestionar', false),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const rejected = r.filter((x): x is PromiseRejectedResult => x.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(String(rejected[0].reason?.message)).toContain('No tienes permiso para hacer esto');
    expect(await holders()).toHaveLength(1);
  });

  it('dos Publicar a la vez: una entra y la otra recibe "Ya se está publicando"', async () => {
    const duena = await makeMember(ctx.db, { name: 'Dueña que publica', permissions: ['web.publicar'] });
    const [ficha] = await ctx.db.select({ id: teamMember.id }).from(teamMember).limit(1);
    await ctx.db.update(teamMember).set({ bio: 'cambio para publicar' }).where(eq(teamMember.id, ficha.id));
    const sim = simulatedPublisher({ seconds: 60, file: '/no/existe' });
    const r = await Promise.allSettled([startPublication(ctx.db, duena, sim), startPublication(ctx.newDb(), duena, sim)]);
    const ok = r.filter((x): x is PromiseFulfilledResult<{ numero: number }> => x.status === 'fulfilled');
    const rejected = r.filter((x): x is PromiseRejectedResult => x.status === 'rejected');
    try {
      expect(ok).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(String(rejected[0].reason?.message)).toContain('Ya se está publicando');
    } finally {
      for (const x of ok) await finishPublication(ctx.db, x.value.numero, true, null);
    }
  });

  it('dos altas en el equipo a la vez quedan con orden distinto', async () => {
    const duena = await makeMember(ctx.db, { name: 'Dueña que da altas', permissions: ['equipo.editar'] });
    const input = (name: string) => ({ name, role: 'Instructora', certification: '', bio: '', kind: 'instructora', photoId: null });
    const r = await overlapOnLock('luma:equipo.orden', [
      () => createTeamMember(ctx.db, duena, input('Uno')),
      () => createTeamMember(ctx.newDb(), duena, input('Dos')),
    ]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const rows = await ctx.db.select({ n: teamMember.name, s: teamMember.sortOrder }).from(teamMember);
    expect(rows.filter((x) => x.n === 'Uno' || x.n === 'Dos')).toHaveLength(2);
    const orders = rows.map((x) => x.s);
    expect(new Set(orders).size).toBe(orders.length);
  });
});
