import type { Instrumentation } from 'next';

/** Next.js la llama una vez al arrancar el servidor. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Durante `next build` no hay servidor ni variables de producción: se revisan al arrancar.
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const { checkEnvOrExit } = await import('@/lib/env-check');
  checkEnvOrExit();
  // El aviso de errores por correo: antes que lo demás, para enterarse también si un reloj no arranca. Tampoco lo impide.
  try {
    const { arrancarAlertas } = await import('@/lib/alertas/arranque');
    await arrancarAlertas();
  } catch (err) {
    console.error('[alertas] no se pudieron arrancar los avisos de errores', err);
  }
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
      }));
    } catch (err) {
      console.error('[limpieza] no se pudo arrancar la limpieza diaria', err);
    }
  }
  if (process.env.NODE_ENV === 'production' || process.env.RELOJ === '1') {
    // El reloj de reservas tampoco debe impedir que el servidor arranque.
    try {
      const { startBookingClock } = await import('@/lib/booking/clock');
      const { db } = await import('@/db');
      startBookingClock(() => db);
    } catch (err) {
      console.error('[reloj] no se pudo arrancar el reloj de reservas', err);
    }
    // El reloj de pagos (3a): vence ventas, vuelve a pedir cobros y reembolsos, y vuelve a aplicar avisos. Su propio try.
    try {
      const { startPagosClock } = await import('@/lib/pagos/reloj');
      const { db } = await import('@/db');
      startPagosClock(() => db);
    } catch (err) {
      console.error('[pagos] no se pudo arrancar el reloj de pagos', err);
    }
    // Los envíos de avisos por correo y por la app (2e): su propio ciclo, junto al reloj y con su propio try.
    try {
      const { db } = await import('@/db');
      const { deliveryDepsFromEnv, startDeliveryLoop } = await import('@/lib/avisos/ciclo');
      const deps = deliveryDepsFromEnv();
      startDeliveryLoop(() => db, () => deps);
    } catch (err) {
      console.error('[avisos] no se pudieron arrancar los envíos de avisos', err);
    }
  }
}

/**
 * Next la llama con cada error del servidor al atender una petición. No devuelve una promesa a propósito: Next la espera.
 * De la petición solo se usa el patrón de su ruta (nunca la dirección, los encabezados ni el cuerpo).
 */
export const onRequestError: Instrumentation.onRequestError = (err, _request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  void import('@/lib/alertas/enganche').then((m) => m.alFallarPeticion(err, context)).catch(() => undefined);
};
