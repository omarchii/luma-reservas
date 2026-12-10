import { db } from '@/db';
import { diasAbiertos, diasQueVe } from '@/lib/booking/dias-abiertos';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { clasesDeHoy } from '@/lib/equipo/inicio/hoy';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import { leerTeEsperan } from '@/lib/equipo/inicio/te-esperan';
import { runEquipoRead } from '@/lib/equipo/sesion';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { circulosDe, claseQueSigue, destinosDe } from './circulos';
import { HacerAlgo } from './hacer-algo';
import { ErrorDeSeccion } from './seccion';
import { TeEsperan } from './te-esperan';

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
export const SeccionTeEsperan: Pieza = async ({ now, quien }) => {
  const r = await runEquipoRead((e) => leerTeEsperan(db, e, now));
  if (!r.ok) return <ErrorDeSeccion seccion="te-esperan" titulo="Te esperan" mensaje={r.message} quien={quien} />;
  return <TeEsperan datos={r.data} quien={quien} ahora={now} />;
};

// ---------- Hacer algo ----------
export const SeccionHacerAlgo: Pieza = async ({ now, permisos }) => {
  const hoy = studioDate(now);
  const perms = new Set(permisos);
  // Lo que se lee solo afina: la clase de «Pasar lista», la ficha de «Mi perfil» y los días de «Reservar» (los mismos que ve
  // la alumna, como «Reservarle» de su ficha). Si no se pudo, los demás círculos salen igual; reservar, con el día de hoy.
  const r = await runEquipoRead(async (e) => ({
    conFicha: e.coachId !== null,
    sigue: perms.has('lista.pasar') && e.coachId !== null ? claseQueSigue(await clasesDeHoy(db, e, now)) : null,
    dias: perms.has('reservas.alumnas') ? diasQueVe(hoy, await getBookingRules(db), await diasAbiertos(db, hoy)) : [hoy],
  }));
  const { conFicha, sigue, dias } = r.ok ? r.data : { conFicha: false, sigue: null, dias: [hoy] };
  const circulos = circulosDe({ permisos: perms, destinos: destinosDe(perms), conFicha, hoy, sigue });
  return circulos.length > 0 ? <HacerAlgo circulos={circulos} hoy={hoy} dias={dias} permisos={permisos} /> : null;
};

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
