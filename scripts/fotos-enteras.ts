import './_env';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Una sola vez: cambia las fotos recortadas de los lugares de la página por la foto entera (ver makeWholePhotos).
 * Las que no guardaron su original se toman de la web. Se puede volver a correr: lo ya hecho se salta.
 * Uso: PHOTO_STORAGE=local pnpm fotos:enteras ../web   (o PHOTO_STORAGE=r2 con sus variables)
 */
function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const webDir = process.argv[2];
  if (!webDir) fail('Falta la carpeta de la web. Ejemplo: pnpm fotos:enteras ../web');
  const mode = process.env.PHOTO_STORAGE;
  if (mode !== 'local' && mode !== 'r2') fail('Falta decir dónde están las fotos: pon PHOTO_STORAGE=local o PHOTO_STORAGE=r2 y vuelve a correrlo.');
  const images = path.resolve(webDir, 'public', 'images');

  const { closeDb, db } = await import('../src/db');
  const { makeWholePhotos } = await import('../src/lib/content/whole-photos');
  const { getPhotoStorage } = await import('../src/lib/photos/storage');
  try {
    const done = await makeWholePhotos(db, getPhotoStorage(), (file) => readFile(path.join(images, file)));
    for (const line of done) console.log(line);
    if (done.length === 0) console.log('Todas las fotos ya estaban enteras.');
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
