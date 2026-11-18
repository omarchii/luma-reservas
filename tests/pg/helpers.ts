import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { createDb, closeDb, type Db } from '@/db';
import { runMigrations } from '@/db/migrate';

/** Un Postgres de verdad (no PGlite) en una carpeta temporal, con todas las migraciones. */
export async function startRealPostgres(): Promise<{ db: Db; url: string; newDb: () => Db; stop: () => Promise<void> }> {
  const dir = mkdtempSync(join(tmpdir(), 'luma-pg-'));
  const port = 54_000 + Math.floor(Math.random() * 900);
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'luma', password: 'luma', port, persistent: false });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('luma');
  const url = `postgres://luma:luma@127.0.0.1:${port}/luma`;
  const db = createDb(url);
  await runMigrations(db, url);
  const extra: Db[] = [];
  return {
    db,
    url,
    // Otra conexión (otro pool): para simular dos personas a la vez.
    newDb: () => {
      const d = createDb(url);
      extra.push(d);
      return d;
    },
    stop: async () => {
      for (const d of [db, ...extra]) await closeDb(d);
      await pg.stop();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
