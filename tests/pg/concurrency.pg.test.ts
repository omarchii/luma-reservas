import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publication, teamMember } from '@/db/schema';
import { setUserPermission, syncCatalog } from '@/lib/permissions/service';
import { seedContent } from '@/lib/content/seed';
import { simulatedPublisher } from '@/lib/publish/providers';
import { startPublication } from '@/lib/publish/service';
import { createTeamMember } from '@/lib/team/service';
import { makeMember } from '../helpers/db';
import { startRealPostgres } from './helpers';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
  await syncCatalog(ctx.db);
});
afterAll(async () => ctx?.stop());

describe('con Postgres real', () => {
  it('dos db:seed a la vez dejan una sola publicación de arranque', async () => {
    await Promise.all([seedContent(ctx.db), seedContent(ctx.newDb())]);
    expect(await ctx.db.select().from(publication)).toHaveLength(1);
  });

  it('lockAccountAdmin: dos dueñas no se pueden quitar a la vez el permiso de manejar cuentas', async () => {
    const a = await makeMember(ctx.db, { name: 'A' });
    const b = await makeMember(ctx.db, { name: 'B' });
    // Solo A y B manejan cuentas. A le quita a B y B le quita a A al mismo tiempo, cada una en su conexión.
    const r = await Promise.allSettled([
      setUserPermission(ctx.db, a, b.id, 'cuentas.gestionar', false),
      setUserPermission(ctx.newDb(), b, a.id, 'cuentas.gestionar', false),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
  });

  it('dos Publicar a la vez: una entra y la otra recibe "Ya se está publicando"', async () => {
    const duena = await makeMember(ctx.db, { name: 'Pub' });
    await ctx.db.update(teamMember).set({ bio: 'cambio para publicar' });
    const sim = simulatedPublisher({ seconds: 60, file: '/no/existe' });
    const r = await Promise.allSettled([startPublication(ctx.db, duena, sim), startPublication(ctx.newDb(), duena, sim)]);
    const rejected = r.filter((x): x is PromiseRejectedResult => x.status === 'rejected');
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(String(rejected[0].reason?.message)).toContain('Ya se está publicando');
  });

  it('dos altas en el equipo a la vez quedan con orden distinto', async () => {
    const duena = await makeMember(ctx.db, { name: 'Alta' });
    const input = (name: string) => ({ name, role: 'Instructora', certification: '', bio: '', kind: 'instructora', photoId: null });
    await Promise.all([createTeamMember(ctx.db, duena, input('Uno')), createTeamMember(ctx.newDb(), duena, input('Dos'))]);
    const orders = (await ctx.db.select({ s: teamMember.sortOrder }).from(teamMember)).map((x) => x.s);
    expect(new Set(orders).size).toBe(orders.length);
  });
});
