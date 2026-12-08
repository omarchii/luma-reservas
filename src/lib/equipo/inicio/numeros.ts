import type { DbOrTx } from '@/db';
import { DEFAULT_BOOKING_RULES, getBookingRules } from '@/lib/booking/rules';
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
  /** El ajuste de «Sin venir», para el texto de su número. Sin `alumnas.ver` no hay cuentas y vale el de arranque. */
  sinVenirDias: number;
};

/** Para seguimiento y los números, cada parte con su permiso. La coach no ve números (5.7). */
export async function leerNumeros(db: DbOrTx, e: Equipo, now: Date): Promise<Numeros> {
  const conAlumnas = e.permissions.has('alumnas.ver');
  const [clases, cuentas, reglas] = await Promise.all([
    e.permissions.has('clases.ver_todas') ? clasesDeHoy(db, e, now) : null,
    conAlumnas ? cuentasFiltros(db, e, now) : null,
    conAlumnas ? getBookingRules(db) : DEFAULT_BOOKING_RULES,
  ]);
  const lugares = clases && resumenDelDia(clases, now);
  return { lugares: lugares && { tomados: lugares.tomados, cupo: lugares.cupo }, cuentas, sinVenirDias: reglas.sinVenirDias };
}
