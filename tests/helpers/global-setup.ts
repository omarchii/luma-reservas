import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import type { TestProject } from 'vitest/node';
import { closeDb, createDb } from '@/db';
import { runMigrations } from '@/db/migrate';

declare module 'vitest' {
  export interface ProvidedContext {
    /** Archivo con la base recién migrada, de la que sale cada base de prueba (tests/helpers/db.ts). */
    baseLista: string;
  }
}

/**
 * Una vez por corrida: prepara una base con todas las migraciones y la guarda en un archivo temporal.
 * Encender una base nueva tarda mucho más que copiar una lista, y casi todas las pruebas usan la suya.
 */
export default async function setup(project: TestProject) {
  const dir = await mkdtemp(path.join(tmpdir(), 'luma-base-'));
  const file = path.join(dir, 'base.tar');
  const db = createDb('pglite:memory');
  await runMigrations(db, 'pglite:memory');
  const blob = await (db as unknown as { $client: PGlite }).$client.dumpDataDir('none');
  await writeFile(file, Buffer.from(await blob.arrayBuffer()));
  await closeDb(db);
  project.provide('baseLista', file);
  return () => rm(dir, { recursive: true, force: true });
}
