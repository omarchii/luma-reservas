import { sql } from 'drizzle-orm';
import type { Db } from '@/db';

/** Las tablas de `public` que de verdad tiene la base. */
export async function publicTableNames(db: Pick<Db, 'execute'>): Promise<string[]> {
  const { rows } = await db.execute(sql`select table_name as n from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
  return (rows as { n: string }[]).map((r) => r.n);
}
