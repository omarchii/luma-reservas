import { databaseUrl } from '@/db';
import { alumnaHost } from '@/lib/alumna/host';
import { driverFromEnv } from '@/lib/email/drivers';
import { storageFromEnv } from '@/lib/photos/storage';
import { publisherFromEnv } from '@/lib/publish/providers';

/**
 * Revisa las variables de entorno al arrancar el servidor (src/instrumentation.ts): si falta algo,
 * el servidor no arranca, en vez de fallar la primera vez que alguien entra, manda un correo o sube una foto.
 * Usa las mismas funciones que la app, así los mensajes son los mismos.
 */
export function checkEnv(env: Record<string, string | undefined> = process.env) {
  databaseUrl(env);
  storageFromEnv(env);
  driverFromEnv(env);
  publisherFromEnv(env);
  alumnaHost(env);
  // Google, completo o nada: con una sola variable el botón saldría y fallaría al tocarlo.
  if (!!env.GOOGLE_CLIENT_ID?.trim() !== !!env.GOOGLE_CLIENT_SECRET?.trim()) {
    throw new Error('Google necesita GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET: pon las dos o ninguna');
  }
  if (env.NODE_ENV === 'production') {
    if (!env.BETTER_AUTH_SECRET) throw new Error('Falta BETTER_AUTH_SECRET en producción');
    if (!env.BETTER_AUTH_URL) throw new Error('Falta BETTER_AUTH_URL en producción');
    if (new URL(env.BETTER_AUTH_URL).host.toLowerCase() === alumnaHost(env)) {
      throw new Error('ALUMNA_HOST no puede ser la misma dirección que BETTER_AUTH_URL: el panel y la app de las alumnas van en direcciones distintas');
    }
    if (env.ALUMNA_CODIGO_FIJO) throw new Error('ALUMNA_CODIGO_FIJO es solo para pruebas: quítala en producción');
    if (!env.CORREO_DESARROLLADOR) throw new Error('Falta CORREO_DESARROLLADOR en producción (a dónde llegan los avisos técnicos, como el vencimiento del token)');
    if (env.PHOTO_STORAGE === 'r2' && !/^[0-9a-f]{32}$/.test(env.R2_ACCOUNT_ID ?? '')) {
      throw new Error('R2_ACCOUNT_ID debe ser el Account ID de Cloudflare (32 caracteres, letras a-f y números). No pegues ahí el "Token value".');
    }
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
