import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { rateLimit, student, studentRateLimit } from '@/db/schema';
import { fixedCode } from '@/lib/alumna/codigo-fijo';
import { errorSummary } from '@/lib/alumna/safe-log';
import { renuevaElCupo, salidaDeCorreo, type Salida } from '@/lib/email/cupo';

/*
 * Cuántos códigos y enlaces se mandan (usuario, 2026-12-24). Los de cada correo cuidan el buzón de esa persona; los del día,
 * que siempre queden correos para las clases, los recibos y el equipo. «Al día» es el día del cupo de Resend: se renueva a
 * las 7 PM de Cancún.
 *
 * Se cuentan en las tablas de límites de Better Auth, con otras claves. Él borra las filas cuyo `last_request` quedó atrás de
 * su ventana más larga (better-auth/dist/api/rate-limiter, `deleteExpiredRows`). Aquí `last_request` es cuándo TERMINA la
 * ventana: mientras sirve está en el futuro y no la borra; después sí, y la tabla no crece.
 */

export const CODIGOS = { porCorreo15Min: 5, porCorreoAlDia: 10, alDia: 75, sinCuentaAlDia: 25 } as const;
export const ENLACES = { porCorreoPorHora: 3, porCorreoAlDia: 5, alDia: 10 } as const;
/** Solo con el código fijo de las pruebas de navegador (como `codesPerIp`): una corrida entra cientos de veces. */
const TOPE_PRUEBAS = 100_000;
const tope = (n: number) => (fixedCode() ? TOPE_PRUEBAS : n);

const MIN = 60_000;
const TODAS = 'correo:codigo:todas';

/** Sin la clave (solo en local y en pruebas: producción no arranca sin ella), una al azar que dura lo que el proceso. */
const claveLocal = randomBytes(32).toString('hex');
/** El correo no se guarda: solo una marca que no se puede leer. */
const marca = (email: string) =>
  createHmac('sha256', process.env.BETTER_AUTH_SECRET?.trim() || claveLocal).update(`luma:tope-correo:${email.trim().toLowerCase()}`).digest('hex');

/** Aparta un lugar en la ventana, o dice que no hay. Una sola sentencia: varias peticiones a la vez no pasan del tope. */
async function aparta(db: DbOrTx, de: 'alumna' | 'equipo', key: string, max: number, hasta: number, now: Date): Promise<boolean> {
  // Las dos tablas tienen las mismas columnas.
  const t = de === 'alumna' ? studentRateLimit : (rateLimit as unknown as typeof studentRateLimit);
  const vencida = sql`${t.lastRequest} <= ${now.getTime()}`;
  const filas = await db
    .insert(t)
    .values({ id: randomUUID(), key, count: 1, lastRequest: hasta })
    .onConflictDoUpdate({
      target: t.key,
      set: {
        count: sql`case when ${vencida} then 1 else ${t.count} + 1 end`,
        lastRequest: sql`case when ${vencida} then excluded.last_request else ${t.lastRequest} end`,
      },
      setWhere: sql`${vencida} or ${t.count} < ${tope(max)}`,
    })
    .returning({ id: t.id });
  return filas.length > 0;
}

const finDelDia = (now: Date) => renuevaElCupo(now).getTime();

/** ¿Se puede pedir otro código para este correo? Cuenta por el correo escrito, tenga cuenta o no. */
export async function puedePedirCodigo(db: DbOrTx, email: string, now = new Date()): Promise<boolean> {
  const m = marca(email);
  return (
    (await aparta(db, 'alumna', `correo:codigo:15min:${m}`, CODIGOS.porCorreo15Min, now.getTime() + 15 * MIN, now)) &&
    (await aparta(db, 'alumna', `correo:codigo:dia:${m}`, CODIGOS.porCorreoAlDia, finDelDia(now), now))
  );
}

/**
 * Justo antes de mandar un código: null si cabe en el día (y lo aparta), o qué tope se llenó. Es solo para el registro del
 * servidor: nunca va en la respuesta ni en un dato de la pantalla.
 */
export async function codigoDeHoyLleno(db: DbOrTx, tipo: string, email: string, now = new Date()): Promise<'sin cuenta' | 'total' | null> {
  if (tipo === 'sign-in') {
    const [cuenta] = await db.select({ id: student.id }).from(student).where(eq(student.email, email.trim().toLowerCase()));
    if (!cuenta && !(await aparta(db, 'alumna', 'correo:codigo:sin-cuenta', CODIGOS.sinCuentaAlDia, finDelDia(now), now))) return 'sin cuenta';
  }
  return (await aparta(db, 'alumna', TODAS, CODIGOS.alDia, finDelDia(now), now)) ? null : 'total';
}

/** ¿Están saliendo los códigos? Para el aviso general de la alumna: es igual para todas y no dice nada de una cuenta. */
export async function salidaDeCodigos(db: DbOrTx, now: Date): Promise<Salida> {
  const salida = await salidaDeCorreo(db, now);
  if (!salida.sale) return salida;
  const [hoy] = await db.select({ van: studentRateLimit.count, hasta: studentRateLimit.lastRequest }).from(studentRateLimit).where(eq(studentRateLimit.key, TODAS));
  if (hoy && hoy.hasta > now.getTime() && hoy.van >= tope(CODIGOS.alDia)) return { sale: false, motivo: 'cupo', hasta: new Date(hoy.hasta) };
  return { sale: true };
}

/** Si no se puede leer, se sigue como si salieran. Lo que no se mandó queda en el registro, como con los topes. */
async function noSale(leer: Promise<Salida>, que: string): Promise<boolean> {
  try {
    const salida = await leer;
    if (!salida.sale) console.error(`[correo] no se mandó ${que}: hoy no están saliendo (${salida.motivo})`);
    return !salida.sale;
  } catch (err) {
    console.error('[correo] no se pudo leer si están saliendo', errorSummary(err));
    return false;
  }
}

/** ¿Va el aviso «Hoy los correos no están saliendo»? Se pregunta antes de mirar la cuenta y de contar los topes. */
export const codigosNoSalen = (db: DbOrTx, now = new Date()) => noSale(salidaDeCodigos(db, now), 'un código de una alumna');
export const enlacesNoSalen = (db: DbOrTx, now = new Date()) => noSale(salidaDeCorreo(db, now), 'un enlace de «Olvidé mi contraseña»');

/** «Olvidé mi contraseña» del equipo: ¿se puede pedir otro enlace para este correo? Tenga cuenta o no. */
export async function puedePedirEnlace(db: DbOrTx, email: string, now = new Date()): Promise<boolean> {
  const m = marca(email);
  return (
    (await aparta(db, 'equipo', `correo:enlace:hora:${m}`, ENLACES.porCorreoPorHora, now.getTime() + 60 * MIN, now)) &&
    (await aparta(db, 'equipo', `correo:enlace:dia:${m}`, ENLACES.porCorreoAlDia, finDelDia(now), now))
  );
}

/** Justo antes de mandar un enlace de «Olvidé mi contraseña»: ¿cabe en los del día? Las invitaciones no cuentan. */
export const quedaEnlaceHoy = (db: DbOrTx, now = new Date()) => aparta(db, 'equipo', 'correo:enlace:todas', ENLACES.alDia, finDelDia(now), now);
