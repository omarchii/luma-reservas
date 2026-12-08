import type { Db } from '@/db';
import { getBookingRules } from '@/lib/booking/rules';
import type { Equipo } from '../acceso';
import { cuentasFiltros } from '../filtros-datos';
import type { Filtro } from '../senas';
import { clasesDeHoy } from './hoy';
import { resumenDelDia } from './saludo';

export type Numeros = {
  /** «22 de 30 lugares tomados hoy», con `clases.ver_todas`. */
  lugares: { tomados: number; cupo: number } | null;
  /** La cuenta de cada filtro, con `alumnas.ver` (la misma de Alumnas). */
  cuentas: Record<Filtro, number> | null;
  /** El ajuste de «Sin venir», para el texto de su número, con `alumnas.ver` (como las cuentas). */
  sinVenirDias: number | null;
};

/**
 * Para seguimiento y los números, cada parte con su permiso. La coach no ve números (5.7). Las lecturas van en paralelo:
 * por eso pide el pool (`Db`) y no una transacción, que tiene una sola conexión y no admite consultas a la vez.
 */
export async function leerNumeros(db: Db, e: Equipo, now: Date): Promise<Numeros> {
  const conAlumnas = e.permissions.has('alumnas.ver');
  const [clases, cuentas, reglas] = await Promise.all([
    e.permissions.has('clases.ver_todas') ? clasesDeHoy(db, e, now) : null,
    conAlumnas ? cuentasFiltros(db, e, now) : null,
    conAlumnas ? getBookingRules(db) : null,
  ]);
  const lugares = clases && resumenDelDia(clases, now);
  return { lugares: lugares && { tomados: lugares.tomados, cupo: lugares.cupo }, cuentas, sinVenirDias: reglas?.sinVenirDias ?? null };
}
