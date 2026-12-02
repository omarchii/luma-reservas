import { createRateLimiter } from '@/lib/rate-limit';

export const CODES_PER_EMAIL = 5;
/** Amplio: en el estudio todas comparten la IP del wifi. */
export const CODES_PER_IP = 20;
/**
 * Solo con el código fijo de las pruebas de navegador (ALUMNA_CODIGO_FIJO, que no existe en producción; ver
 * codesPerIp en src/lib/alumna-auth.ts): todas entran desde la misma IP, y las del 2b y el 2c pasan de 20 en una corrida.
 */
export const CODES_PER_IP_PRUEBAS = 200;
export const CODE_WINDOW_MS = 15 * 60_000;

export type CodeLimiter = { allow(email: string, ip: string, now?: number): boolean };

/**
 * Cuántos códigos para entrar se pueden pedir: 5 por correo y 20 por IP cada 15 minutos. En memoria
 * (src/lib/rate-limit.ts): se reinicia en cada despliegue y alcanza con una sola instancia.
 */
export function createCodeLimiter(opts: { perIp?: number } = {}): CodeLimiter {
  const byEmail = createRateLimiter(CODES_PER_EMAIL, CODE_WINDOW_MS);
  const byIp = createRateLimiter(opts.perIp ?? CODES_PER_IP, CODE_WINDOW_MS);
  return {
    allow(email, ip, now = Date.now()) {
      // Primero la IP: si ya no puede, se corta ahí y no se gasta el cupo del correo (así una IP
      // agotada no puede seguir quemando el de otras alumnas). Un rechazo por correo sí gasta el de la IP.
      return byIp(ip, now) && byEmail(email.trim().toLowerCase(), now);
    },
  };
}
