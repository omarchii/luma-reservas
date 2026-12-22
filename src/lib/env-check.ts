import { databaseUrl } from '@/db';
import { correoDeAlertas } from '@/lib/alertas/entorno';
import { alumnaHost } from '@/lib/alumna/host';
import { vapidFromEnv } from '@/lib/avisos/vapid';
import { driverFromEnv } from '@/lib/email/drivers';
import { pagosFromEnv } from '@/lib/pagos/entorno';
import { storageFromEnv } from '@/lib/photos/storage';
import { publisherFromEnv } from '@/lib/publish/providers';

/**
 * Revisa las variables de entorno al arrancar el servidor (src/instrumentation.ts): si falta algo,
 * el servidor no arranca, en vez de fallar la primera vez que alguien entra, manda un correo o sube una foto.
 * `scripts/release.ts` la corre antes de migrar, para no tocar la base si la versión nueva no podría arrancar.
 * Usa las mismas funciones que la app, así los mensajes son los mismos.
 */
export function checkEnv(env: Record<string, string | undefined> = process.env) {
  databaseUrl(env);
  storageFromEnv(env);
  driverFromEnv(env);
  publisherFromEnv(env);
  pagosFromEnv(env);
  alumnaHost(env);
  correoDeAlertas(env);
  // Google, completo o nada: con una sola variable el botón saldría y fallaría al tocarlo.
  if (!!env.GOOGLE_CLIENT_ID?.trim() !== !!env.GOOGLE_CLIENT_SECRET?.trim()) {
    throw new Error('Google necesita GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET: pon las dos o ninguna');
  }
  // Los avisos de la app: las dos llaves o ninguna, y con su formato (lectura 9 del plan del 2e).
  const vapid = vapidFromEnv(env);
  if (env.NODE_ENV === 'production') {
    if (!env.BETTER_AUTH_SECRET) throw new Error('Falta BETTER_AUTH_SECRET en producción');
    if (!env.BETTER_AUTH_URL) throw new Error('Falta BETTER_AUTH_URL en producción');
    if (new URL(env.BETTER_AUTH_URL).host.toLowerCase() === alumnaHost(env)) {
      throw new Error('ALUMNA_HOST no puede ser la misma dirección que BETTER_AUTH_URL: el panel y la app de las alumnas van en direcciones distintas');
    }
    if (env.ALUMNA_CODIGO_FIJO) throw new Error('ALUMNA_CODIGO_FIJO es solo para pruebas: quítala en producción');
    if (env.ALUMNA_FILTRADAS_LOCAL) throw new Error('ALUMNA_FILTRADAS_LOCAL es solo para pruebas: quítala en producción');
    if (env.E2E) throw new Error('E2E es solo para pruebas: quítala en producción (abre una ruta que borra pases y reabre «Crea tu contraseña»)');
    if (env.NEXT_PUBLIC_E2E) throw new Error('NEXT_PUBLIC_E2E es solo para pruebas: quítala en producción (deja pausar las cuentas de los avisos)');
    if (env.PHOTO_STORAGE === 'r2' && !/^[0-9a-f]{32}$/.test(env.R2_ACCOUNT_ID ?? '')) {
      throw new Error('R2_ACCOUNT_ID debe ser el Account ID de Cloudflare (32 caracteres, letras a-f y números). No pegues ahí el "Token value".');
    }
    if (!vapid) throw new Error('Faltan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en producción (los avisos de la app). Genéralas una vez con pnpm avisos:llaves');
  }
}

/** Para el arranque: Next solo anota el error y deja el proceso vivo sin atender, así que mejor salir y que el despliegue falle a la vista. */
export function checkEnvOrExit() {
  try {
    checkEnv();
  } catch (err) {
    console.error(`[arranque] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
