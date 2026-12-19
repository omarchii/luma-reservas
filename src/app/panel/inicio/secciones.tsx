import { db } from '@/db';
import { diasAbiertos, diasQueVe } from '@/lib/booking/dias-abiertos';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { leerCelebrar } from '@/lib/equipo/inicio/celebrar';
import { clasesDeHoy, leerClasesDeHoy, unaVez } from '@/lib/equipo/inicio/hoy';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import { leerSemanaCoach } from '@/lib/equipo/inicio/semana';
import { leerTeEsperan } from '@/lib/equipo/inicio/te-esperan';
import { leerUltimo } from '@/lib/equipo/inicio/ultimo';
import { runEquipoRead } from '@/lib/equipo/sesion';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { VistaCelebrar } from './celebrar';
import { circulosDe, claseQueSigue, destinosDe } from './circulos';
import { VistaClases } from './clases-hoy';
import { HacerAlgo } from './hacer-algo';
import { VistaUltimo } from './lo-ultimo';
import { VistaNumeros } from './numeros';
import { ErrorDeSeccion } from './seccion';
import { VistaSeguimiento } from './seguimiento';
import { VistaSemana } from './semana-coach';
import { TeEsperan } from './te-esperan';
import { titulosDeClases } from './titulos';

/*
 * Las piezas del Inicio, en el servidor. Cada una pide su dato por su lado y, si falla, solo ella cambia por su error:
 *
 *   const r = await runEquipoRead((e) => leerX(db, e, now));
 *   if (!r.ok) return <ErrorDeSeccion seccion="x" titulo="…" quien={quien} permisos={permisos} />;
 *   return <VistaX datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
 *
 * Con su vista en `VISTAS` (vistas.ts). La hora es siempre `now`, la de la página. Vacía, la vista devuelve `null` y no deja
 * hueco (salvo «Te esperan», que enseña su vacío). Lo que dos piezas leen igual se pide con `unaVez` o `clasesDeHoy` (hoy.ts).
 */

export type PropsSeccion = {
  /** La hora de la página. */ now: Date;
  quien: Quien;
  permisos: PermissionKey[];
  /** Si ya se leyó (el Inicio de un puesto cuenta sus atajos con ella), la ficha de esa lectura: «Mi perfil» sale igual en los dos lados. */
  conFicha?: boolean;
};
type Pieza = (p: PropsSeccion) => Promise<React.ReactNode>;

// ---------- Te esperan ----------
export const SeccionTeEsperan: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => leerTeEsperan(db, e, now), 'inicio:te-esperan');
  if (!r.ok) return <ErrorDeSeccion seccion="te-esperan" titulo="Te esperan" quien={quien} permisos={permisos} />;
  return <TeEsperan datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- Hacer algo ----------
export const SeccionHacerAlgo: Pieza = async ({ now, permisos, conFicha: yaLeida }) => {
  const hoy = studioDate(now);
  const perms = new Set(permisos);
  // Lo que se lee solo afina: la clase de «Pasar lista», la ficha de «Mi perfil» y los días de «Reservar» y «Cancelar» (los
  // mismos que ve la alumna, como «Reservarle» de su ficha). Si no se pudo, los demás círculos salen igual; reservar, con el día de hoy.
  const r = await runEquipoRead(async (e) => ({
    conFicha: e.coachId !== null,
    sigue: perms.has('lista.pasar') && e.coachId !== null ? claseQueSigue(await clasesDeHoy(db, e, now)) : null,
    dias: perms.has('reservas.alumnas') || perms.has('clases.cancelar') ? diasQueVe(hoy, await getBookingRules(db), await diasAbiertos(db, hoy)) : [hoy],
  }), 'inicio:hacer-algo');
  const { conFicha: leida, sigue, dias } = r.ok ? r.data : { conFicha: false, sigue: null, dias: [hoy] };
  const conFicha = yaLeida ?? leida;
  const circulos = circulosDe({ permisos: perms, destinos: destinosDe(perms), conFicha, hoy, sigue });
  return circulos.length > 0 ? <HacerAlgo circulos={circulos} hoy={hoy} dias={dias} permisos={permisos} /> : null;
};

// ---------- Para celebrar hoy ----------
export const SeccionCelebrar: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => leerCelebrar(db, e, now), 'inicio:celebrar');
  if (!r.ok) return <ErrorDeSeccion seccion="celebrar" titulo="Para celebrar hoy" quien={quien} permisos={permisos} />;
  return <VistaCelebrar datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- Las clases de hoy ----------
export const SeccionClases: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => leerClasesDeHoy(db, e, now), 'inicio:clases');
  if (!r.ok) return <ErrorDeSeccion seccion="clases" {...titulosDeClases(quien)} quien={quien} permisos={permisos} />;
  return <VistaClases datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- La semana de la coach ----------
export const SeccionSemana: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => leerSemanaCoach(db, e, now), 'inicio:semana');
  if (!r.ok) return <ErrorDeSeccion seccion="semana" titulo="Tu semana" quien={quien} permisos={permisos} />;
  return <VistaSemana datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- Para seguimiento ----------
/** Lo mismo para «Para seguimiento» y «Cómo va el estudio»: una sola lectura por petición. */
const numerosDeHoy = (e: Equipo, now: Date) => unaVez(`numeros:${e.id}`, () => leerNumeros(db, e, now));

export const SeccionSeguimiento: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => numerosDeHoy(e, now), 'inicio:seguimiento');
  if (!r.ok) return <ErrorDeSeccion seccion="seguimiento" titulo="Para seguimiento" quien={quien} permisos={permisos} />;
  return <VistaSeguimiento datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- Cómo va el estudio ----------
export const SeccionNumeros: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => numerosDeHoy(e, now), 'inicio:numeros');
  if (!r.ok) return <ErrorDeSeccion seccion="numeros" titulo="Cómo va el estudio" quien={quien} permisos={permisos} />;
  return <VistaNumeros datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};

// ---------- Lo último ----------
export const SeccionUltimo: Pieza = async ({ now, quien, permisos }) => {
  const r = await runEquipoRead((e) => leerUltimo(db, e, now), 'inicio:ultimo');
  if (!r.ok) return <ErrorDeSeccion seccion="ultimo" titulo="Lo último" quien={quien} permisos={permisos} />;
  return <VistaUltimo datos={r.data} quien={quien} permisos={permisos} ahora={now} />;
};
