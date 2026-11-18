import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startRealPostgres } from './helpers';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterAll(async () => ctx?.stop());

it('migra contra Postgres real', async () => {
  const r = await ctx.db.execute(sql`select count(*)::int as n from "permission"`);
  expect(r.rows[0]).toEqual({ n: 0 });
});
