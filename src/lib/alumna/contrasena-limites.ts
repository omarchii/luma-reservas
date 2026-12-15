import { createRateLimiter } from '@/lib/rate-limit';

/*
 * Los límites de la contraseña de la alumna (spec, §7). En memoria, como code-limit.ts: se reinician en cada despliegue y
 * alcanzan con una sola instancia. Ninguno es un candado fijo (uno fijo dejaría a cualquiera bloquearle la cuenta a otra).
 */

export const FALLOS_POR_CORREO = 5;
export const FALLOS_POR_IP = 20;
/** Solo con el código fijo de las pruebas (la misma condición que codesPerIp en alumna-auth.ts). */
export const POR_IP_PRUEBAS = 200;
export const VENTANA_MS = 15 * 60_000;
const MAX_LLAVES = 5000;
const DEJAR_LLAVES = 4000;

/**
 * Fallos al entrar con contraseña. Solo cuentan los «no coinciden»; mirar no gasta y entrar bien borra los del correo.
 * Con intentos a la vez, mirar en el `before` y sumar en el `after` dejaría pasar la ráfaga entera (entre los dos corre el
 * hash): por eso el `before` aparta el intento con `reserve` (mirar y sumar sin pausa entre los dos) y el `after` lo
 * devuelve con `release` si al final no fue un «no coinciden».
 */
export type FailLimiter = {
  blocked(email: string, ip: string, now?: number): boolean;
  fail(email: string, ip: string, now?: number): void;
  /** Si no está frenado, suma el intento como fallo de una vez y regresa `true`; si lo está, no suma y regresa `false`. */
  reserve(email: string, ip: string, now?: number): boolean;
  /** Devuelve un intento apartado que no terminó en «no coinciden». */
  release(email: string, ip: string, now?: number): void;
  clear(email: string): void;
};

type Cuenta = { n: number; reset: number };
const limpio = (email: string) => email.trim().toLowerCase();

function podar(m: Map<string, Cuenta>, now: number) {
  for (const [k, c] of m) if (c.reset <= now) m.delete(k);
  let sobran = m.size - DEJAR_LLAVES;
  for (const k of m.keys()) {
    if (sobran-- <= 0) break;
    m.delete(k);
  }
}

function vivo(m: Map<string, Cuenta>, k: string, now: number): Cuenta | undefined {
  const c = m.get(k);
  if (c && c.reset <= now) {
    m.delete(k);
    return undefined;
  }
  return c;
}

function sumar(m: Map<string, Cuenta>, k: string, now: number) {
  const c = vivo(m, k, now);
  if (c) {
    c.n += 1;
    return;
  }
  if (m.size >= MAX_LLAVES) podar(m, now);
  m.set(k, { n: 1, reset: now + VENTANA_MS });
}

function restar(m: Map<string, Cuenta>, k: string, now: number) {
  const c = vivo(m, k, now);
  if (!c) return;
  c.n -= 1;
  if (c.n <= 0) m.delete(k);
}

export function createFailLimiter(opts: { perIp?: number } = {}): FailLimiter {
  const perIp = opts.perIp ?? FALLOS_POR_IP;
  const porCorreo = new Map<string, Cuenta>();
  const porIp = new Map<string, Cuenta>();
  // Primero la IP, como code-limit.ts. El correo es el escrito, exista o no: no se lee la base (no revela nada).
  const blocked = (email: string, ip: string, now = Date.now()) =>
    (vivo(porIp, ip, now)?.n ?? 0) >= perIp || (vivo(porCorreo, limpio(email), now)?.n ?? 0) >= FALLOS_POR_CORREO;
  const fail = (email: string, ip: string, now = Date.now()) => {
    sumar(porIp, ip, now);
    sumar(porCorreo, limpio(email), now);
  };
  return {
    blocked,
    fail,
    reserve(email, ip, now = Date.now()) {
      if (blocked(email, ip, now)) return false;
      fail(email, ip, now);
      return true;
    },
    release(email, ip, now = Date.now()) {
      restar(porIp, ip, now);
      restar(porCorreo, limpio(email), now);
    },
    clear(email) {
      porCorreo.delete(limpio(email));
    },
  };
}

export type ContrasenaLimites = {
  fallos: FailLimiter;
  /** Paso 1, «¿ya tiene cuenta?»: 5 por correo y 20 por IP. */
  correoNuevo(email: string, ip: string, now?: number): boolean;
  /** Paso 2, revisar la contraseña: 30 por IP. */
  contrasenaNueva(ip: string, now?: number): boolean;
  /** Tu cuenta: 5 códigos por alumna (además del createCodeLimiter de hoy). */
  pedirCodigo(alumnaId: string, now?: number): boolean;
  /** Tu cuenta: 10 confirmaciones por alumna (además de los 3 intentos por código del plugin). */
  confirmar(alumnaId: string, now?: number): boolean;
  /** guardarContrasena: 10 por alumna. */
  guardar(alumnaId: string, now?: number): boolean;
};

export function createContrasenaLimites(opts: { pruebas?: boolean } = {}): ContrasenaLimites {
  const porIp = (n: number) => (opts.pruebas ? POR_IP_PRUEBAS : n);
  const correoIp = createRateLimiter(porIp(20), VENTANA_MS);
  const correoCorreo = createRateLimiter(5, VENTANA_MS);
  const nuevaIp = createRateLimiter(porIp(30), VENTANA_MS);
  const codigo = createRateLimiter(5, VENTANA_MS);
  const confirma = createRateLimiter(10, VENTANA_MS);
  const guarda = createRateLimiter(10, VENTANA_MS);
  return {
    fallos: createFailLimiter({ perIp: porIp(FALLOS_POR_IP) }),
    // Primero la IP: si ya no puede, no gasta el cupo del correo de otra.
    correoNuevo: (email, ip, now = Date.now()) => correoIp(ip, now) && correoCorreo(limpio(email), now),
    contrasenaNueva: (ip, now = Date.now()) => nuevaIp(ip, now),
    pedirCodigo: (id, now = Date.now()) => codigo(id, now),
    confirmar: (id, now = Date.now()) => confirma(id, now),
    guardar: (id, now = Date.now()) => guarda(id, now),
  };
}
