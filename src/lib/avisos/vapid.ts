import { alumnaOrigin } from '@/lib/alumna/host';

type Env = Record<string, string | undefined>;

export type Vapid = { publicKey: string; privateKey: string; subject: string };

const B64URL = /^[A-Za-z0-9_-]+$/;
const byteLength = (s: string) => Buffer.from(s, 'base64url').length;

/** El asunto cuando la dirección de la app no es https (en local). */
const FALLBACK_SUBJECT = 'mailto:hola@lumapilates.mx';

/**
 * Las llaves de los avisos de la app (lectura 9). null si no están: sin ellas no se manda push y la app sigue igual.
 * Las dos o ninguna. El asunto que piden Apple y Google es la dirección de la app; web-push 3.6.7 solo acepta https: o
 * mailto: (lanza con http://reservas.localhost:3000), así que en local va el buzón del estudio.
 */
export function vapidFromEnv(env: Env = process.env): Vapid | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey && !privateKey) return null;
  if (!publicKey || !privateKey) throw new Error('Los avisos de la app necesitan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY: pon las dos o ninguna');
  // La pública es un punto P-256 sin comprimir (65 bytes) y la privada, 32 bytes; las dos en base64url.
  if (!B64URL.test(publicKey) || byteLength(publicKey) !== 65 || !B64URL.test(privateKey) || byteLength(privateKey) !== 32) {
    throw new Error('VAPID_PUBLIC_KEY o VAPID_PRIVATE_KEY no tienen el formato correcto: genéralas con pnpm avisos:llaves');
  }
  const origin = alumnaOrigin(env);
  return { publicKey, privateKey, subject: origin.startsWith('https://') ? origin : FALLBACK_SUBJECT };
}

/** La llave pública, para el navegador. null si el servidor no tiene llaves. */
export function pushPublicKey(env: Env = process.env): string | null {
  return vapidFromEnv(env)?.publicKey ?? null;
}
