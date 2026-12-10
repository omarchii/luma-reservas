import { db } from '@/db';
import type { Equipo } from '@/lib/equipo/acceso';
import { leerCelebrar } from '@/lib/equipo/inicio/celebrar';
import { clasesDeHoy, unaVez } from '@/lib/equipo/inicio/hoy';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import { leerSemanaCoach } from '@/lib/equipo/inicio/semana';
import { leerUltimo } from '@/lib/equipo/inicio/ultimo';
import { runEquipoRead } from '@/lib/equipo/sesion';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { VistaCelebrar } from './celebrar';
import { VistaClases } from './clases-hoy';
import { VistaUltimo } from './lo-ultimo';
import { VistaNumeros } from './numeros';
import { ErrorDeSeccion } from './seccion';
import { VistaSeguimiento } from './seguimiento';
import { VistaSemana } from './semana-coach';
import { titulosDeClases } from './titulos';

/*
 * Las piezas del Inicio, en el servidor. Cada una pide su dato por su lado y, si falla, solo ella cambia por su error:
 *
 *   const r = await runEquipoRead((e) => leerX(db, e, now));
 *   if (!r.ok) return <ErrorDeSeccion seccion="x" titulo="…" mensaje={r.message} quien={quien} permisos={permisos} />;
 *   return <VistaX datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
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
export const SeccionCelebrar: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => leerCelebrar(db, e, now));
  if (!r.ok) return <ErrorDeSeccion seccion="celebrar" titulo="Para celebrar hoy" mensaje={r.message} quien={quien} permisos={permisos} />;
  return <VistaCelebrar datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- Las clases de hoy ----------
export const SeccionClases: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => clasesDeHoy(db, e, now));
  if (!r.ok) return <ErrorDeSeccion seccion="clases" {...titulosDeClases(quien)} mensaje={r.message} quien={quien} permisos={permisos} />;
  return <VistaClases datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- La semana de la coach ----------
export const SeccionSemana: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => leerSemanaCoach(db, e, now));
  if (!r.ok) return <ErrorDeSeccion seccion="semana" titulo="Tu semana" mensaje={r.message} quien={quien} permisos={permisos} />;
  return <VistaSemana datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- Para seguimiento ----------
/** Lo mismo para «Para seguimiento» y «Cómo va el estudio»: una sola lectura por petición. */
const numerosDeHoy = (e: Equipo, now: Date) => unaVez(`numeros:${e.id}`, () => leerNumeros(db, e, now));

export const SeccionSeguimiento: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => numerosDeHoy(e, now));
  if (!r.ok) return <ErrorDeSeccion seccion="seguimiento" titulo="Para seguimiento" mensaje={r.message} quien={quien} permisos={permisos} />;
  return <VistaSeguimiento datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- Cómo va el estudio ----------
export const SeccionNumeros: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => numerosDeHoy(e, now));
  if (!r.ok) return <ErrorDeSeccion seccion="numeros" titulo="Cómo va el estudio" mensaje={r.message} quien={quien} permisos={permisos} />;
  return <VistaNumeros datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- Lo último ----------
export const SeccionUltimo: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => leerUltimo(db, e, now));
  if (!r.ok) return <ErrorDeSeccion seccion="ultimo" titulo="Lo último" mensaje={r.message} quien={quien} permisos={permisos} />;
  return <VistaUltimo datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};
