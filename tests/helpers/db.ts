import { createDb, type Db } from '@/db';
import { runMigrations } from '@/db/migrate';

/** Base nueva en memoria, con todas las migraciones aplicadas. */
export async function createTestDb(): Promise<Db> {
  const db = createDb('pglite:memory');
  await runMigrations(db, 'pglite:memory');
  return db;
}
