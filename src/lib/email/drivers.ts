import type { Respuesta } from './cupo';
import { claseDeFalla, ResendError } from './fallas';

export type { Respuesta };

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /**
   * Opcional: la misma llave en dos envíos hace que Resend mande el correo una sola vez (`Idempotency-Key`, dura 24 h).
   * Los avisos la pasan (una por aviso y canal) para que una vuelta que retoma un aviso ya mandado no lo repita.
   */
  idempotencyKey?: string;
};
export interface EmailDriver {
  send(msg: EmailMessage): Promise<void>;
}

export function consoleDriver(log: (...args: unknown[]) => void = console.log): EmailDriver {
  return {
    async send(msg) {
      log(`\n— Correo para ${msg.to} —\nAsunto: ${msg.subject}\n\n${msg.text}\n— fin del correo —\n`);
    },
  };
}

/** El `name` del error que devuelve Resend en el cuerpo, o null si no es JSON. */
function errorName(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    return parsed && typeof parsed === 'object' && 'name' in parsed && typeof parsed.name === 'string' ? parsed.name : null;
  } catch {
    return null;
  }
}

/**
 * Lo más que se espera a Resend. Si no responde, el envío lanza (un error `TimeoutError`) y quien manda lo cuenta como
 * fallo, no como enviado. Así una vuelta de avisos nunca se traba más allá de su presupuesto y de los 10 minutos en que
 * otra la retomaría (y repetiría el correo).
 */
export const RESEND_TIMEOUT_MS = 15_000;

/**
 * Resend respondió 409 `invalid_idempotent_request`: esa llave ya se usó con otro cuerpo (por ejemplo, un despliegue
 * cambió el texto entre el primer envío y el reintento). El correo de esa llave ya salió una vez: quien manda lo cuenta
 * como enviado. Sin datos de la alumna en el mensaje.
 */
export class AlreadySentError extends Error {
  constructor() {
    super('Resend: ese correo ya salió con la misma llave (409 invalid_idempotent_request)');
    this.name = 'AlreadySentError';
  }
}

/** Los gastados hoy: «Your used daily email sending quota. Only sent to free plan users» (docs/api-reference/rate-limit). */
function usadosDe(res: Response): number | null {
  const v = res.headers.get('x-resend-daily-quota')?.trim();
  return v && /^\d{1,9}$/.test(v) ? Number(v) : null;
}

/** `alContestar` recibe lo que dijo Resend de cada envío; si truena, el envío sigue igual. */
export function resendDriver(
  apiKey: string,
  from: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = RESEND_TIMEOUT_MS,
  alContestar?: (r: Respuesta) => void,
): EmailDriver {
  const contar = (res: Response, falla: Respuesta['falla']) => {
    try {
      alContestar?.({ a: new Date(), usados: usadosDe(res), falla });
    } catch {
      // Contar es aparte: el correo ya tiene su resultado.
    }
  };
  return {
    async send(msg) {
      const res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...(msg.idempotencyKey ? { 'Idempotency-Key': msg.idempotencyKey } : {}),
        },
        body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return contar(res, null);
      const text = await res.text();
      const codigo = errorName(text);
      if (res.status === 409 && msg.idempotencyKey && codigo === 'invalid_idempotent_request') {
        contar(res, 'otra'); // no dice si los correos están saliendo ahora
        throw new AlreadySentError();
      }
      const err = new ResendError(res.status, codigo, text);
      contar(res, claseDeFalla(err));
      throw err;
    },
  };
}

/**
 * El proveedor según EMAIL_PROVIDER: `resend` o `console`. Un valor desconocido («Resend», «resend » con espacio) lanza,
 * en cualquier ambiente: antes caía sin avisar en la consola y ningún correo salía (caso de Fable del 2e-avisos).
 * Sin la variable (o vacía), la consola, salvo en producción. En producción solo vale `resend` (F6 de la revisión de la 5a,
 * 2026-12-14): con `console` no salía ningún correo y los códigos para entrar y los avisos se escribían en el registro.
 */
export function driverFromEnv(env: Record<string, string | undefined> = process.env, alContestar?: (r: Respuesta) => void): EmailDriver {
  const provider = env.EMAIL_PROVIDER;
  if (provider === 'resend') {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error('Faltan RESEND_API_KEY o EMAIL_FROM');
    return resendDriver(env.RESEND_API_KEY, env.EMAIL_FROM, fetch, RESEND_TIMEOUT_MS, alContestar);
  }
  if (provider && provider !== 'console') throw new Error(`EMAIL_PROVIDER no válido: "${provider}". Usa "resend" o "console".`);
  if (env.NODE_ENV === 'production') {
    if (!provider) throw new Error('Falta EMAIL_PROVIDER en producción');
    throw new Error('EMAIL_PROVIDER=console no se permite en producción: ningún correo saldría y los códigos para entrar quedarían en el registro. Usa EMAIL_PROVIDER=resend con RESEND_API_KEY y EMAIL_FROM.');
  }
  return consoleDriver();
}
