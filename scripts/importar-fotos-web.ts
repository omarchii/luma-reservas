import './_env';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Sube las fotos que hoy usa la web, solo la primera vez: a las fichas del equipo recién cargadas
 * (sin foto y sin cambios) y a los espacios de la galería que no tienen foto.
 * Uso: PHOTO_STORAGE=local pnpm fotos:importar ../web   (o PHOTO_STORAGE=r2 con sus variables)
 */
function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Dónde está la base, sin usuario ni contraseña. */
function describeDatabase(url: string) {
  if (url.startsWith('pglite:')) return `PGlite en ${url.slice('pglite:'.length)}`;
  try {
    const u = new URL(url);
    return `Postgres en ${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`;
  } catch {
    return 'Postgres (no se pudo leer la dirección)';
  }
}

async function main() {
  const webDir = process.argv[2];
  if (!webDir) fail('Falta la carpeta de la web. Ejemplo: pnpm fotos:importar ../web');
  const mode = process.env.PHOTO_STORAGE;
  if (mode !== 'local' && mode !== 'r2') {
    fail('Falta decir dónde guardar las fotos: pon PHOTO_STORAGE=local (carpeta en disco) o PHOTO_STORAGE=r2 (Cloudflare R2) y vuelve a correrlo.');
  }
  const images = path.resolve(webDir, 'public', 'images');

  const { closeDb, databaseUrl, db } = await import('../src/db');
  const { importWebPhotos } = await import('../src/lib/content/import-photos');
  const { getPhotoStorage, photoDir } = await import('../src/lib/photos/storage');
  const storage = getPhotoStorage();

  console.log(`Fotos de: ${images}`);
  console.log(`Se guardan en: ${mode === 'r2' ? `R2, bucket ${process.env.R2_BUCKET}` : `la carpeta ${photoDir()}`}`);
  console.log(`Base de datos: ${describeDatabase(databaseUrl())}`);

  try {
    const done = await importWebPhotos(db, storage, (file) => readFile(path.join(images, file)));
    for (const line of done) console.log(line);
    if (done.length === 0) console.log('No había fotos que traer.');
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
