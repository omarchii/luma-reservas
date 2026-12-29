import { randomUUID } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, nominaCorreccion } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { cerrarPeriodo } from '@/lib/nomina/cerrar';
import { type Visto, diferencias } from '@/lib/nomina/diferencias';
import { cuentaDePeriodo, leerBase } from '@/lib/nomina/leer';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { at } from './booking';

/* Lo que comparten las pruebas de lo que cambia después de cerrar. */

const Q = (desde: string, hasta: string): PeriodoN => ({ desde, hasta, cada: 'quincena', corto: false });
export const S = (desde: string, hasta: string): PeriodoN => ({ desde, hasta, cada: 'semana', corto: false });
export const ENE1 = Q('2027-01-01', '2027-01-15');
export const ENE2 = Q('2027-01-16', '2027-01-31');
export const FEB1 = Q('2027-02-01', '2027-02-15');
export const EL16 = at('2027-01-16', '10:00');
export const EL20 = at('2027-01-20', '10:00');
export const FEB = at('2027-02-01', '10:00');

export function lasDe(db: () => Db) {
  const difs = async (solo?: { cierreId: string; coachId: string }) => diferencias(db(), await leerBase(db()), EL20, solo);
  return {
    difs,
    /** Lo que se ve de esa coach en ese periodo cerrado antes de guardar: la diferencia por decidir y sus correcciones. */
    seVe: async (cierreId: string, coachId: string): Promise<Visto> => {
      const [d] = await difs({ cierreId, coachId });
      const x = nominaCorreccion;
      const suyas = await db().select({ id: x.id }).from(x).where(and(eq(x.cierreId, cierreId), eq(x.coachId, coachId)));
      return { vio: Object.fromEntries((d?.causas ?? []).map((c) => [c.clave, c.cents])), vioCorrecciones: suyas.map((f) => f.id) };
    },
    /** Cada una: la coach, cuánto y cada causa con lo suyo. */
    resumen: async () => (await difs()).map((d) => [d.nombre, d.cents, ...d.causas.map((c) => [c.clave, c.cents])]),
    /** La lista corregida: vinieron las primeras `n`, y las demás faltaron. */
    vinieron: async (claseId: string, n: number) => {
      const filas = await db().select({ id: booking.id }).from(booking).where(eq(booking.classId, claseId)).orderBy(asc(booking.id));
      for (const [i, { id }] of filas.entries()) await db().update(booking).set(i < n ? { status: 'tomada', attendance: 'llego' } : { status: 'falta', attendance: 'falta' }).where(eq(booking.id, id));
    },
    /** Se corrige quién la dio, como lo hará N2: solo la coach; de quién era no se toca. */
    laDio: async (claseId: string, coachId: string) => void (await db().update(classSession).set({ coachId }).where(eq(classSession.id, claseId))),
    /** Cierra de verdad, con lo que se ve. */
    cerrar: async (e: Equipo, p: PeriodoN, now: Date): Promise<string> => {
      const { coaches } = await cuentaDePeriodo(db(), await leerBase(db()), p, now);
      const r = await cerrarPeriodo(db(), e, { id: randomUUID(), periodo: p, vio: Object.fromEntries(coaches.map((c) => [c.coachId, c.totalCents])) }, now);
      if (r.estado !== 'cerrado') throw new Error(`No se cerró: ${JSON.stringify(r)}`);
      return r.cierreId;
    },
  };
}
