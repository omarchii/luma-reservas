import webpush from 'web-push';
import { errorKind } from '@/lib/alumna/safe-log';
import type { PushMessage } from './canales';
import type { Vapid } from './vapid';

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
/** 'gone': el servicio dice que ese aparato ya no existe (404 o 410) y se da de baja. */
export type PushOutcome = 'ok' | 'gone' | 'error';
export type PushSender = (to: PushTarget, msg: PushMessage) => Promise<PushOutcome>;

/** 429 (demasiados envíos a ese aparato) o una falla del servicio: vale la pena un segundo intento (lectura 17). */
const retryable = (status: unknown) => status === 429 || (typeof status === 'number' && status >= 500);

/**
 * Manda con web-push. Nunca lanza: el resultado dice qué pasó. Ante 429 o 5xx espera `retryDelayMs` y lo intenta
 * una vez más. Al registro solo va el estado HTTP.
 */
export function webPushSender(vapid: Vapid, opts: { retryDelayMs?: number } = {}): PushSender {
  const retryDelayMs = opts.retryDelayMs ?? 2_000;
  return async (to, msg) => {
    for (let attempt = 1; ; attempt++) {
      try {
        await webpush.sendNotification({ endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } }, msg.payload, {
          TTL: msg.ttl,
          urgency: msg.urgency,
          topic: msg.topic,
          timeout: 10_000,
          vapidDetails: vapid,
        });
        return 'ok';
      } catch (err) {
        const status = (err as { statusCode?: unknown }).statusCode;
        if (status === 404 || status === 410) return 'gone';
        if (attempt === 1 && retryable(status)) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          continue;
        }
        // El error de web-push trae la dirección del aparato en su mensaje: no va al registro.
        console.error('[avisos] el servicio de push no aceptó un aviso:', typeof status === 'number' ? status : errorKind(err));
        return 'error';
      }
    }
  };
}
