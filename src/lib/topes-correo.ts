import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt, sql } from 'drizzle-orm';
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
const SIN_CUENTA = 'correo:codigo:sin-cuenta';
const ENLACES_TODAS = 'correo:enlace:todas';

/** Sin la clave (solo en local y en pruebas: producción no arranca sin ella), una al azar que dura lo que el proceso. */
const claveLocal = randomBytes(32).toString('hex');
/** El correo no se guarda: solo una marca que no se puede leer. */
const marca = (email: string) =>
  createHmac('sha256', process.env.BETTER_AUTH_SECRET?.trim() || claveLocal).update(`luma:tope-correo:${email.trim().toLowerCase()}`).digest('hex');

type De = 'alumna' | 'equipo';
// Las dos tablas tienen las mismas columnas.
const tabla = (de: De) => (de === 'alumna' ? studentRateLimit : (rateLimit as unknown as typeof studentRateLimit));
/** Un lugar apartado; `hasta`: cuándo termina su ventana. */
type Lugar = { de: De; key: string; hasta: number };

/** Aparta un lugar en la ventana, o null si no hay. Una sola sentencia: varias peticiones a la vez no pasan del tope. */
async function aparta(db: DbOrTx, de: De, key: string, max: number, hasta: number, now: Date): Promise<Lugar | null> {
  const t = tabla(de);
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
    .returning({ hasta: t.lastRequest });
  return filas.length > 0 ? { de, key, hasta: filas[0].hasta } : null;
}

/** Devuelve un lugar. Si su ventana ya terminó, no toca la nueva. */
async function devuelve(db: DbOrTx, { de, key, hasta }: Lugar): Promise<void> {
  const t = tabla(de);
  await db.update(t).set({ count: sql`${t.count} - 1` }).where(and(eq(t.key, key), eq(t.lastRequest, hasta), gt(t.count, 0)));
}

/** Los dos topes de un correo: el corto y el del día. Si no cabe en el del día, tampoco gasta el corto. null: cupo en los dos. */
async function cualSeLleno(db: DbOrTx, corto: Promise<Lugar | null>, alDia: () => Promise<Lugar | null>): Promise<'corto' | 'dia' | null> {
  const lugar = await corto;
  if (!lugar) return 'corto';
  if (await alDia()) return null;
  await devuelve(db, lugar);
  return 'dia';
}

/** Si esa ventana de la alumna está llena, cuándo termina; si no, null. No aparta nada. */
async function llenoHasta(db: DbOrTx, key: string, max: number, now: Date): Promise<number | null> {
  const [fila] = await db.select({ van: studentRateLimit.count, hasta: studentRateLimit.lastRequest }).from(studentRateLimit).where(eq(studentRateLimit.key, key));
  return fila && fila.hasta > now.getTime() && fila.van >= tope(max) ? fila.hasta : null;
}

const finDelDia = (now: Date) => renuevaElCupo(now).getTime();

/** Qué tope de un correo se llenó; `hasta`: cuándo se renueva el del día. */
export type TopeDeCodigo = { cual: '15min' } | { cual: 'dia'; hasta: Date };

/**
 * Pide lugar para otro código de este correo: null si cupo, o qué tope se llenó. Cuenta por el correo escrito, tenga cuenta o
 * no. Con los dos llenos manda el del día: esperar unos minutos no sirve. `cabe: false`: ya no cupo en el límite en memoria;
 * no aparta nada, solo dice cuál.
 */
export async function topeDeCodigo(db: DbOrTx, email: string, { cabe = true, now = new Date() }: { cabe?: boolean; now?: Date } = {}): Promise<TopeDeCodigo | null> {
  const m = marca(email);
  const delDia = `correo:codigo:dia:${m}`;
  const lleno = cabe
    ? await cualSeLleno(
        db,
        aparta(db, 'alumna', `correo:codigo:15min:${m}`, CODIGOS.porCorreo15Min, now.getTime() + 15 * MIN, now),
        () => aparta(db, 'alumna', delDia, CODIGOS.porCorreoAlDia, finDelDia(now), now),
      )
    : 'corto';
  if (lleno === null) return null;
  const hasta = lleno === 'dia' ? finDelDia(now) : await llenoHasta(db, delDia, CODIGOS.porCorreoAlDia, now);
  return hasta === null ? { cual: '15min' } : { cual: 'dia', hasta: new Date(hasta) };
}

/** `devolver`: el código no salió y su lugar queda para otro. */
type LugarDeHoy = { lleno: 'sin cuenta' | 'total' } | { lleno: null; devolver: () => Promise<void> };

/**
 * Justo antes de mandar un código: lo aparta de los del día, o dice qué tope se llenó. Es solo para el registro del
 * servidor: nunca va en la respuesta ni en un dato de la pantalla.
 */
export async function apartarCodigoDeHoy(db: DbOrTx, tipo: string, email: string, now = new Date()): Promise<LugarDeHoy> {
  const lugares: Lugar[] = [];
  const cabe = async (key: string, max: number) => {
    const lugar = await aparta(db, 'alumna', key, max, finDelDia(now), now);
    if (lugar) lugares.push(lugar);
    return lugar !== null;
  };
  const devolver = async () => {
    for (const lugar of lugares.splice(0)) await devuelve(db, lugar);
  };
  if (tipo === 'sign-in') {
    const [cuenta] = await db.select({ id: student.id }).from(student).where(eq(student.email, email.trim().toLowerCase()));
    if (!cuenta && !(await cabe(SIN_CUENTA, CODIGOS.sinCuentaAlDia))) return { lleno: 'sin cuenta' };
  }
  if (await cabe(TODAS, CODIGOS.alDia)) return { lleno: null, devolver };
  await devolver();
  return { lleno: 'total' };
}

/** ¿Están saliendo los códigos? Para el aviso general de la alumna: es igual para todas y no dice nada de una cuenta. */
export async function salidaDeCodigos(db: DbOrTx, now: Date): Promise<Salida> {
  const salida = await salidaDeCorreo(db, now);
  if (!salida.sale) return salida;
  const hasta = await llenoHasta(db, TODAS, CODIGOS.alDia, now);
  return hasta === null ? { sale: true } : { sale: false, motivo: 'cupo', hasta: new Date(hasta) };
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
  const lleno = await cualSeLleno(
    db,
    aparta(db, 'equipo', `correo:enlace:hora:${m}`, ENLACES.porCorreoPorHora, now.getTime() + 60 * MIN, now),
    () => aparta(db, 'equipo', `correo:enlace:dia:${m}`, ENLACES.porCorreoAlDia, finDelDia(now), now),
  );
  return lleno === null;
}

/** Justo antes de mandar un enlace de «Olvidé mi contraseña»: ¿cabe en los del día? Las invitaciones no cuentan. */
export const quedaEnlaceHoy = async (db: DbOrTx, now = new Date()) => (await aparta(db, 'equipo', ENLACES_TODAS, ENLACES.alDia, finDelDia(now), now)) !== null;
/** Ese enlace no salió: su lugar queda para otro. `now`: la hora con que se apartó. */
export const devolverEnlaceDeHoy = (db: DbOrTx, now: Date) => devuelve(db, { de: 'equipo', key: ENLACES_TODAS, hasta: finDelDia(now) });
