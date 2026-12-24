import { randomUUID } from 'node:crypto';
import type { DbOrTx } from '@/db';
import { errorSummary } from '@/lib/alumna/safe-log';
import { sendEmail } from '@/lib/email';
import { anotarFallaDeAcceso } from './cupo';
import { AlreadySentError, type EmailMessage } from './drivers';
import { claseDeFalla } from './fallas';

/*
 * Los correos sin los que no se entra: códigos de la alumna y enlaces del equipo. Si Resend falla un momento, se intenta
 * otra vez con la misma llave y el mismo cuerpo: aunque el primero sí hubiera salido, llega uno solo.
 */

/** Cuánto se espera antes de cada reintento, y desde cuándo ya no empieza otro. */
type Ritmo = { esperas: readonly number[]; presupuestoMs: number };
/** Nadie espera la respuesta. Muy por debajo de los 10 minutos que vale un código. */
export const DE_FONDO: Ritmo = { esperas: [2_000, 8_000, 30_000], presupuestoMs: 120_000 };
/** La persona está viendo el botón. */
export const ESPERANDO: Ritmo = { esperas: [1_500], presupuestoMs: 5_000 };

type Opciones = Partial<Ritmo> & {
  /** Se pregunta antes de cada reintento. Con false se deja de intentar, sin error: ese correo ya no hace falta. */
  sigue?: () => boolean;
  dormir?: (ms: number) => Promise<void>;
};
const esperar = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

/** Manda y, si la falla es pasajera, reintenta (de fondo, si no se dice). Si no sale, lanza el último error. */
export async function mandarAcceso(db: DbOrTx, msg: EmailMessage, opts: Opciones = {}): Promise<void> {
  const { esperas = DE_FONDO.esperas, presupuestoMs = DE_FONDO.presupuestoMs, sigue = () => true, dormir = esperar } = opts;
  const correo = { ...msg, idempotencyKey: `acceso-${randomUUID()}` };
  const inicio = Date.now();
  for (let i = 0; ; i++) {
    try {
      return await sendEmail(correo);
    } catch (err) {
      if (err instanceof AlreadySentError) return;
      // Las de cupo y de cuenta ya las anotó `sendEmail`.
      if (claseDeFalla(err) !== 'pasajera') throw err;
      if (!sigue()) return;
      if (i >= esperas.length || Date.now() - inicio + esperas[i] > presupuestoMs) {
        // Un solo intento sin respuesta (con la persona esperando no caben dos) no alcanza para decir que no sale ninguno.
        if (i > 0 || !seAgotoElTiempo(err)) await anotar(db, new Date(inicio));
        throw err;
      }
    }
    await dormir(esperas[i]);
    if (!sigue()) return;
  }
}

/** No contestó o no se pudo conectar a tiempo. */
function seAgotoElTiempo(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const causa = err.cause;
  return err.name === 'TimeoutError' || (typeof causa === 'object' && causa !== null && 'code' in causa && causa.code === 'UND_ERR_CONNECT_TIMEOUT');
}

async function anotar(db: DbOrTx, desde: Date) {
  try {
    await anotarFallaDeAcceso(db, new Date(), desde);
  } catch (err) {
    console.error('[correo] no se pudo guardar que los accesos no están saliendo', errorSummary(err));
  }
}

/** Quién va mandando cada código. Solo los que van en camino: `termina` quita el suyo. */
const turnos = new Map<string, symbol>();

/** Un código nuevo anula al anterior del mismo correo y tipo: el reintento del anterior se detiene y no llega después. */
export function turnoDeCodigo(tipo: string, email: string) {
  const clave = `${tipo}:${email.trim().toLowerCase()}`;
  const mio = Symbol(tipo);
  turnos.set(clave, mio);
  const sigue = () => turnos.get(clave) === mio;
  return { sigue, termina: () => void (sigue() && turnos.delete(clave)) };
}
