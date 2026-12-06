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

/**
 * Lo más que se espera a Resend. Si no responde, el envío lanza (un error `TimeoutError`) y quien manda lo cuenta como
 * fallo, no como enviado. Así una vuelta de avisos nunca se traba más allá de su presupuesto y de los 10 minutos en que
 * otra la retomaría (y repetiría el correo).
 */
export const RESEND_TIMEOUT_MS = 15_000;

export function resendDriver(apiKey: string, from: string, fetchImpl: typeof fetch = fetch, timeoutMs = RESEND_TIMEOUT_MS): EmailDriver {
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
      if (!res.ok) throw new Error(`Resend respondió ${res.status}: ${await res.text()}`);
    },
  };
}

/**
 * El proveedor según EMAIL_PROVIDER: `resend` o `console`. Un valor desconocido («Resend», «resend » con espacio) lanza,
 * en cualquier ambiente: antes caía sin avisar en la consola y ningún correo salía (caso de Fable del 2e-avisos).
 * Sin la variable (o vacía), la consola, salvo en producción.
 */
export function driverFromEnv(env: Record<string, string | undefined> = process.env): EmailDriver {
  const provider = env.EMAIL_PROVIDER;
  if (provider === 'resend') {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error('Faltan RESEND_API_KEY o EMAIL_FROM');
    return resendDriver(env.RESEND_API_KEY, env.EMAIL_FROM);
  }
  if (provider && provider !== 'console') throw new Error(`EMAIL_PROVIDER no válido: "${provider}". Usa "resend" o "console".`);
  if (!provider && env.NODE_ENV === 'production') {
    throw new Error('Falta EMAIL_PROVIDER en producción');
  }
  return consoleDriver();
}
