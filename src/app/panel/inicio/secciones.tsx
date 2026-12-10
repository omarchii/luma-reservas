import type { Quien } from '@/lib/equipo/inicio/saludo';
import type { PermissionKey } from '@/lib/permissions/catalog';

/*
 * Las piezas del Inicio, en el servidor. Cada una pide su dato por su lado y, si falla, solo ella cambia por su error:
 *
 *   const r = await runEquipoRead((e) => leerX(db, e, now));
 *   if (!r.ok) return <ErrorDeSeccion seccion="x" titulo="…" mensaje={r.message} quien={quien} />;
 *   return <VistaX datos={r.data} quien={quien} ahora={now} />;
 *
 * Con su vista en `VISTAS` (vistas.ts). La hora es siempre `now`, la de la página. Vacía, la vista devuelve `null` y no deja
 * hueco (salvo «Te esperan», que enseña su vacío). Lo que dos piezas leen igual se pide con `unaVez` o `clasesDeHoy` (hoy.ts).
 */

export type PropsSeccion = { /** La hora de la página. */ now: Date; quien: Quien; permisos: PermissionKey[] };
type Pieza = (p: PropsSeccion) => Promise<React.ReactNode>;

// ---------- Te esperan ----------
export const SeccionTeEsperan: Pieza = async () => null;

// ---------- Hacer algo ----------
export const SeccionHacerAlgo: Pieza = async () => null;

// ---------- Para celebrar hoy ----------
export const SeccionCelebrar: Pieza = async () => null;

// ---------- Las clases de hoy ----------
export const SeccionClases: Pieza = async () => null;

// ---------- La semana de la coach ----------
export const SeccionSemana: Pieza = async () => null;

// ---------- Para seguimiento ----------
export const SeccionSeguimiento: Pieza = async () => null;

// ---------- Cómo va el estudio ----------
export const SeccionNumeros: Pieza = async () => null;

// ---------- Lo último ----------
export const SeccionUltimo: Pieza = async () => null;
