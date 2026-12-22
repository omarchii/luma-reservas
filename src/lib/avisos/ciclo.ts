import type { Db } from '@/db';
import { alumnaOrigin } from '@/lib/alumna/host';
import { errorSummary } from '@/lib/alumna/safe-log';
import { sendEmail } from '@/lib/email';
import { emailAssetsBase } from '@/lib/email/assets';
import { writeState } from '@/lib/system-state';
import { setDeliveryKick } from './empujon';
import { BATCH, deliverRound, type DeliveryDeps } from './entrega';
import { webPushSender } from './push';
import { vapidFromEnv } from './vapid';

const MIN = 60_000;
/** Cuánto espera el empujón: lo justo para que la transacción que dejó el aviso termine. */
export const KICK_DELAY_MS = 2_000;
/** Resend acepta 2 correos por segundo y los comparte con los códigos para entrar: uno por segundo les deja lugar (lectura 12). */
const EMAIL_GAP_MS = 1_000;

/** Lo que necesita una vuelta, de las variables de entorno. */
export function deliveryDepsFromEnv(env: Record<string, string | undefined> = process.env): DeliveryDeps {
  const vapid = vapidFromEnv(env);
  return { sendEmail, push: vapid ? webPushSender(vapid) : null, origin: alumnaOrigin(env), assetsBase: emailAssetsBase(env), emailGapMs: EMAIL_GAP_MS };
}

const g = globalThis as unknown as { __lumaAvisosCiclo?: ReturnType<typeof setInterval> };

/**
 * En el servidor: una vuelta al arrancar, cada minuto y a los 2 segundos de cada empujón. Nunca lanza.
 * Nunca dos vueltas a la vez en el proceso: si toca una (el minuto o un empujón) mientras otra corre, se da una sola
 * al terminar esa. Así la pausa de un segundo entre correos (lectura 12) vale para todo el proceso.
 * Una sola vez por proceso: false si ya estaba.
 */
export function startDeliveryLoop(getDb: () => Db, getDeps: () => DeliveryDeps): boolean {
  if (g.__lumaAvisosCiclo) return false;
  let running = false;
  let again = false;
  let kickTimer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    void Promise.resolve()
      .then(() => deliverRound(getDb(), new Date(), getDeps()))
      .then((r) => {
        // Una tanda llena de tomados (no de terminados: uno que truena no frena a los demás): puede quedar más.
        if (r.tomados >= BATCH) again = true;
        // Al terminar y no al empezar: una vuelta colgada, o que siempre falla, se nota en /api/salud/relojes.
        return writeState(getDb(), 'avisos.reloj', new Date().toISOString());
      })
      .catch((err) => console.error('[avisos] falló una vuelta de envíos:', errorSummary(err)))
      .finally(() => {
        running = false;
        if (again) {
          again = false;
          run();
        }
      });
  };
  const t = setInterval(run, MIN);
  t.unref?.();
  g.__lumaAvisosCiclo = t;
  setDeliveryKick(() => {
    if (kickTimer) return;
    kickTimer = setTimeout(() => {
      kickTimer = undefined;
      run();
    }, KICK_DELAY_MS);
    kickTimer.unref?.();
  });
  run();
  return true;
}

/** Detiene el ciclo del proceso (para las pruebas). */
export function stopDeliveryLoop(): void {
  clearInterval(g.__lumaAvisosCiclo);
  g.__lumaAvisosCiclo = undefined;
  setDeliveryKick(undefined);
}
