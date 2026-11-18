import './_env';

/**
 * Corre una vez la limpieza diaria: borra las fotos que nada usa (con más de 24 horas) y los avisos de
 * más de 180 días. En producción el servidor ya la corre solo cada día.
 * Uso: PHOTO_STORAGE=local pnpm limpiar   (o PHOTO_STORAGE=r2 con sus variables)
 */
function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const mode = process.env.PHOTO_STORAGE;
  if (mode !== 'local' && mode !== 'r2') {
    fail('Falta decir dónde están las fotos: pon PHOTO_STORAGE=local (carpeta en disco) o PHOTO_STORAGE=r2 (Cloudflare R2) y vuelve a correrlo.');
  }
  const { closeDb, db } = await import('../src/db');
  const { cleanupNotifications, cleanupPhotos } = await import('../src/lib/maintenance/cleanup');
  const { getPhotoStorage } = await import('../src/lib/photos/storage');
  try {
    const photos = await cleanupPhotos(db, getPhotoStorage());
    const notices = await cleanupNotifications(db);
    console.log(`Fotos borradas: ${photos}`);
    console.log(`Avisos borrados: ${notices}`);
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
