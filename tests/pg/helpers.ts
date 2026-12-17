import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { createDb, closeDb, type Db } from '@/db';
import { runMigrations } from '@/db/migrate';

export interface RealPostgres {
  db: Db;
  url: string;
  /** Otra conexión (otro pool): para simular dos personas a la vez. */
  newDb: () => Db;
  /**
   * Cierra los pools de `newDb()` (también el del `hold` de `overlap`). Cada uno se queda abierto hasta `stop()`: un archivo
   * con muchos casos de dos personas pasa de las 100 conexiones de Postgres (53300). Se llama en un `afterEach`.
   */
  closeExtras: () => Promise<void>;
  stop: () => Promise<void>;
}

/** Pide al sistema un puerto libre de verdad. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => resolve(port));
    });
  });
}

const removeDir = (dir: string) => {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  } catch (err) {
    const mensaje = err instanceof Error ? err.message : String(err);
    console.warn(`No se pudo borrar la carpeta temporal ${dir}: ${mensaje}; se puede borrar a mano`);
  }
};

/** Un Postgres de verdad (no PGlite) en una carpeta temporal, con todas las migraciones. */
export async function startRealPostgres(): Promise<RealPostgres> {
  const dir = mkdtempSync(join(tmpdir(), 'luma-pg-'));
  const port = await freePort();
  // UTF-8 como producción y la CI: en Windows, initdb toma la codificación del sistema (WIN1252) y no acepta «→» ni otros caracteres.
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'luma', password: 'luma', port, persistent: false, initdbFlags: ['--encoding=UTF8', '--locale=C'] });
  const extra: Db[] = [];
  let db: Db | undefined;
  const shutdown = async () => {
    await Promise.allSettled([db, ...extra].filter((d): d is Db => !!d).map((d) => closeDb(d)));
    try {
      // Con persistent:false, stop() también borra la carpeta y en Windows puede lanzar EBUSY.
      await pg.stop().catch((err: NodeJS.ErrnoException) => {
        if (err?.code !== 'EBUSY') throw err;
        console.warn(`No se pudo borrar la carpeta temporal ${dir}: ${err.message}; se puede borrar a mano`);
      });
    } finally {
      removeDir(dir);
    }
  };
  try {
    await pg.initialise();
    await pg.start();
    await pg.createDatabase('luma');
    const url = `postgres://luma:luma@127.0.0.1:${port}/luma`;
    db = createDb(url);
    await runMigrations(db, url);
    return {
      db,
      url,
      newDb: () => {
        const d = createDb(url);
        extra.push(d);
        return d;
      },
      closeExtras: async () => {
        await Promise.allSettled(extra.splice(0).map((d) => closeDb(d)));
      },
      stop: shutdown,
    };
  } catch (err) {
    await Promise.allSettled([db].filter((d): d is Db => !!d).map((d) => closeDb(d)));
    await pg.stop().catch(() => {});
    removeDir(dir);
    throw err;
  }
}
