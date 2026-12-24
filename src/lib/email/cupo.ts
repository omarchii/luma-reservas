import { eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { systemState } from '@/db/schema';
import { readState, type StateKey } from '@/lib/system-state';
import type { ClaseDeFalla } from './fallas';

/*
 * Cuántos correos van hoy y si están saliendo, con lo que contesta Resend. Es un dato de todo el sistema: no guarda a quién
 * se le escribió. El día es UTC, como el del cupo: cambia a las 7 PM de Cancún
 * (https://resend.com/docs/api-reference/rate-limit, leída el 2026-12-24).
 */

const CLAVE: StateKey = 'correo.salida';
const MIN = 60_000;
const DIA = 24 * 60 * MIN;
/** Los del plan gratis. Solo en ese plan llega el conteo del día. */
export const CUPO_DIARIO = 100;
/**
 * Con cuántos gastados empieza a esperar cada correo que puede esperar (usuario, 2026-12-24). Los accesos y lo que le pasa a
 * una clase no se frenan nunca. `recibo` vale para el de la compra en línea y el de Caja.
 */
export const FRENOS = { recibo: 70, recordatorio: 85 } as const;
/**
 * Cuánto se cree una falla que no dice cuándo se quita. Corto: mientras vale no se piden códigos, y si el proveedor ya volvió
 * nadie se queda afuera de más. Un correo que sale la quita antes.
 */
const FALLA_VALE_MS = 5 * MIN;
/** Recién cambiado el día, el conteo que llega puede ser todavía el de ayer. */
const CAMBIO_DE_DIA_MS = 2 * MIN;

type Falla = { motivo: 'cupo' | 'falla'; hasta: string };
type Guardado = { a: string; dia?: string; usados?: number; falla?: Falla | null };
/** Lo que contestó Resend a un envío. `falla` null: salió. */
export type Respuesta = { a: Date; usados: number | null; falla: ClaseDeFalla | null };

export const diaDelCupo = (d: Date) => d.toISOString().slice(0, 10);
/** Cuándo se renueva el cupo del día. */
export const renuevaElCupo = (d: Date) => new Date((Math.floor(d.getTime() / DIA) + 1) * DIA);

/** Hasta cuándo se cree que no hay cupo. En la primera hora del día puede ser todavía el de ayer: se vuelve a ver en 10 minutos. */
export const sinCupoHasta = (d: Date) => (d.getTime() % DIA < 60 * MIN ? new Date(d.getTime() + 10 * MIN) : renuevaElCupo(d));

/** Suma lo nuevo a lo guardado, salvo que ya haya algo más reciente (dos envíos a la vez terminan en cualquier orden). */
async function guardar(db: DbOrTx, nuevo: Guardado, siNoHay?: 'cupo') {
  const viejo = sql`${systemState.value}`;
  await db
    .insert(systemState)
    .values({ key: CLAVE, value: nuevo })
    .onConflictDoUpdate({
      target: systemState.key,
      set: { value: sql`${viejo} || excluded.value`, updatedAt: sql`now()` },
      setWhere: siNoHay
        ? sql`${viejo} ->> 'a' <= ${nuevo.a} and not coalesce(${viejo} #>> '{falla,motivo}' = ${siNoHay} and ${viejo} #>> '{falla,hasta}' > ${nuevo.a}, false)`
        : sql`${viejo} ->> 'a' <= ${nuevo.a}`,
    });
}

export async function anotarRespuesta(db: DbOrTx, r: Respuesta): Promise<void> {
  const nuevo: Guardado = { a: r.a.toISOString() };
  if (r.usados !== null && r.a.getTime() % DIA >= CAMBIO_DE_DIA_MS) Object.assign(nuevo, { dia: diaDelCupo(r.a), usados: r.usados });
  if (r.falla === null) nuevo.falla = null;
  else if (r.falla === 'cupo') nuevo.falla = { motivo: 'cupo', hasta: sinCupoHasta(r.a).toISOString() };
  else if (r.falla === 'cuenta') nuevo.falla = { motivo: 'falla', hasta: new Date(r.a.getTime() + FALLA_VALE_MS).toISOString() };
  await guardar(db, nuevo);
}

/** Un código o un enlace no salió ni con los reintentos. Si ya se sabía que era por cupo, se queda ese motivo. */
export async function anotarFallaDeAcceso(db: DbOrTx, a: Date): Promise<void> {
  await guardar(db, { a: a.toISOString(), falla: { motivo: 'falla', hasta: new Date(a.getTime() + FALLA_VALE_MS).toISOString() } }, 'cupo');
}

const leer = (db: DbOrTx) => readState<Guardado>(db, CLAVE);
const usadosHoy = (g: Guardado | null, now: Date) => (g && g.dia === diaDelCupo(now) ? (g.usados ?? null) : null);
const fallaVigente = (g: Guardado | null, now: Date) => (g?.falla && Date.parse(g.falla.hasta) > now.getTime() ? g.falla : null);

/** Cuántos correos lleva gastados el estudio hoy, según Resend. null: no hay dato, o es de ayer. */
export async function correosDeHoy(db: DbOrTx, now: Date): Promise<number | null> {
  return usadosHoy(await leer(db), now);
}

/** ¿Este correo, que puede esperar, espera a que se renueve el cupo (`renuevaElCupo`)? Sin dato, no. */
export async function esperaPorCupo(db: DbOrTx, quien: keyof typeof FRENOS, now: Date): Promise<boolean> {
  const g = await leer(db);
  return (usadosHoy(g, now) ?? 0) >= FRENOS[quien] || fallaVigente(g, now)?.motivo === 'cupo';
}

export type Salida = { sale: true } | { sale: false; motivo: 'cupo' | 'falla'; hasta: Date };

/** ¿Están saliendo los correos? Para un aviso general en la pantalla: es igual para todos y no dice nada de una cuenta. */
export async function salidaDeCorreo(db: DbOrTx, now: Date): Promise<Salida> {
  const g = await leer(db);
  const falla = fallaVigente(g, now);
  if (falla) return { sale: false, motivo: falla.motivo, hasta: new Date(falla.hasta) };
  if ((usadosHoy(g, now) ?? 0) >= CUPO_DIARIO) return { sale: false, motivo: 'cupo', hasta: renuevaElCupo(now) };
  return { sale: true };
}
