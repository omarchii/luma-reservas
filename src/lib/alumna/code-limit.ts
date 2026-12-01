import { createRateLimiter } from '@/lib/rate-limit';

export const CODES_PER_EMAIL = 5;
/** Amplio: en el estudio todas comparten la IP del wifi. */
export const CODES_PER_IP = 20;
export const CODE_WINDOW_MS = 15 * 60_000;

export type CodeLimiter = { allow(email: string, ip: string, now?: number): boolean };

/**
 * Cuántos códigos para entrar se pueden pedir: 5 por correo y 20 por IP cada 15 minutos. En memoria
 * (src/lib/rate-limit.ts): se reinicia en cada despliegue y alcanza con una sola instancia.
 */
export function createCodeLimiter(): CodeLimiter {
  const byEmail = createRateLimiter(CODES_PER_EMAIL, CODE_WINDOW_MS);
  const byIp = createRateLimiter(CODES_PER_IP, CODE_WINDOW_MS);
  return {
    allow(email, ip, now = Date.now()) {
      // Los dos cuentan siempre: un intento rechazado por el correo también gasta el de la IP.
      const emailOk = byEmail(email.trim().toLowerCase(), now);
      const ipOk = byIp(ip, now);
      return emailOk && ipOk;
    },
  };
}
