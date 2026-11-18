/** Next.js la llama una vez al arrancar el servidor. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Durante `next build` no hay servidor ni variables de producción: se revisan al arrancar.
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const { checkEnvOrExit } = await import('@/lib/env-check');
  checkEnvOrExit();
  if (process.env.NODE_ENV === 'production' || process.env.LIMPIEZA === '1') {
    // La limpieza nunca debe impedir que el servidor arranque: si algo falla aquí, solo se anota.
    try {
      const { startMaintenanceScheduler } = await import('@/lib/maintenance/run');
      const { db } = await import('@/db');
      const { getPhotoStorage } = await import('@/lib/photos/storage');
      const { getPublisher } = await import('@/lib/publish/providers');
      startMaintenanceScheduler(() => ({
        db,
        storage: getPhotoStorage(),
        publisher: getPublisher(),
        developerEmail: process.env.CORREO_DESARROLLADOR,
        repo: process.env.GITHUB_REPO,
      }));
    } catch (err) {
      console.error('[limpieza] no se pudo arrancar la limpieza diaria', err);
    }
  }
}
