import type { DbOrTx } from '@/db';
import { coachShortName } from '@/lib/booking/coach-name';
import { greetingFor } from '@/lib/greeting';
import { studioDate } from '@/lib/booking/time';
import { tomadosDe } from '@/lib/panel/lugares';
import { hayLugarLibre } from '@/lib/panel/reservar';
import { nombreDeFicha, type Equipo } from '../acceso';
import type { ClaseEquipo } from '../dia';
import { fechaLarga } from './fechas';
import type { Cierre } from './cierre';
import { cierreDeHoyPara, clasesDeHoy } from './hoy';
import { sigueA, type FraseDia, type QueSigue } from './textos';

/**
 * Lo de la frase de la foto y, para que «Sigue…» avance con la página abierta (`SaludoDelDia`), las que aún no empezaban al
 * leer, en orden (`siguen`): `sigue` es la primera.
 */
export type ResumenDia = FraseDia & { siguen: (QueSigue & { startsAt: Date })[] };
/** Lo del saludo que no lee la base: sale también mientras carga y si no se pudo cargar. */
export type SaludoBase = {
  nombre: string;
  fecha: string;
  /** «Buenos días», «Buenas tardes» o «Buenas noches» (`greetingFor`). */
  momento: string;
};
/** 'estudio' con «Ver todas las clases», 'coach' con solo las suyas, 'otro' sin ninguno (saludo sin frase). */
export type Quien = 'estudio' | 'coach' | 'otro';
export type Saludo = SaludoBase & { quien: Quien; dia: ResumenDia | null };

/**
 * El nombre de pila, la fecha y el momento del día. A una coach (`ficha`: el nombre de su ficha de coach), el nombre corto de
 * las tarjetas, para que un nombre compuesto salga entero («Mary Tere», como el dibujo; decisión del usuario del 2026-12-12);
 * a las demás, la primera palabra de su cuenta.
 */
export const saludoBase = (nombre: string, now: Date, ficha: string | null = null): SaludoBase => ({
  nombre: ficha ? coachShortName(ficha) : (nombre.trim().split(/\s+/)[0] ?? ''),
  fecha: fechaLarga(studioDate(now)),
  momento: greetingFor(now),
});

/**
 * Clases, lugares tomados (reservas en pie), cupo y la que sigue (la próxima que no ha empezado). Solo programadas: lo que se
 * canceló, sola o al cerrar, no cuenta. `cierre`: lo que está cerrado hoy para esta persona (`cierreDeHoyPara`).
 */
export function resumenDelDia(clases: ClaseEquipo[], now: Date, cierre: Cierre | null = null): ResumenDia {
  const vivas = clases.filter((c) => c.status === 'programada');
  const siguen = vivas
    .filter((c) => c.startsAt > now)
    .sort((a, b) => +a.startsAt - +b.startsAt)
    .map((c) => ({ startsAt: c.startsAt, time: c.time, coach: c.coach.short, llena: !hayLugarLibre(c) }));
  return {
    clases: vivas.length,
    // «lugares tomados hoy»: también los apartados mientras pagan (H8), como «Llena» de arriba.
    tomados: vivas.reduce((n, c) => n + tomadosDe(c), 0),
    cupo: vivas.reduce((n, c) => n + c.lugares.length, 0),
    sigue: sigueA(siguen, now),
    siguen,
    // «Hoy el estudio está cerrado.» solo cuando la sección también lo dice (regla 3): con el día cerrado desde una hora, no.
    ...(cierre?.parte === 'dia' && !cierre.desde ? { cerrado: true } : {}),
  };
}

/** La frase de la foto: pura, en `textos.ts` (la pinta también el navegador). */
export { fraseSaludo } from './textos';

/** El saludo: todo el equipo; la coach cuenta solo sus clases. */
export async function leerSaludo(db: DbOrTx, e: Equipo, now: Date): Promise<Saludo> {
  const base = saludoBase(e.name, now, await nombreDeFicha(db, e.id));
  const todas = e.permissions.has('clases.ver_todas');
  if (!todas && !e.permissions.has('clases.ver_propias')) return { ...base, quien: 'otro', dia: null };
  const [leidas, cierre] = await Promise.all([clasesDeHoy(db, e, now), cierreDeHoyPara(db, e, now)]);
  const clases = leidas.filter((c) => todas || c.coach.id === e.coachId);
  return { ...base, quien: todas ? 'estudio' : 'coach', dia: resumenDelDia(clases, now, cierre) };
}
