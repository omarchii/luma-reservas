import path from 'node:path';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { migrate as migrateLite } from 'drizzle-orm/pglite/migrator';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { isPglite, type Db } from './index';
import type * as schema from './schema';

export async function runMigrations(db: Db, url: string) {
  const migrationsFolder = path.join(process.cwd(), 'drizzle');
  if (isPglite(url)) {
    await migrateLite(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder });
  } else {
    await migratePg(db, { migrationsFolder });
  }
}
