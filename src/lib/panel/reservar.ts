import { DIAS, DIAS_TITULO } from '@/lib/alumna/fechas';
import { laHora, weekdayOf } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { GENERIC_ERROR } from '@/lib/messages';

/*
 * Reservar por una alumna (spec 6.2): qué paso va y qué quiso decir el servidor. Los textos de error son los de
 * `PlaceTakenError`, `ClassFullError` y `NoCreditError` (lib/booking/core.ts) como los ve el equipo (`paraEquipo`); la
 * prueba los amarra a esas clases.
 */

/** `ya-cambiada`: se quiso cambiar otra vez y resultó que el cambio anterior sí se había guardado, en otra clase. */
export type PasoReservar = 'buscar' | 'clase' | 'lugar' | 'sin-clases' | 'llena' | 'ya-cambiada';
export type QueDijo = 'ganado' | 'llena' | 'sin-clases' | 'otro';

export const LUGAR_GANADO = 'Alguien acaba de tomar ese lugar. Elige otro.';
export const CLASE_LLENA = 'Esta clase está llena.';
/** Al cambiarla: la reserva que se iba a cambiar ya no está en pie (`lockOwnBooking`): la pantalla de atrás quedó vieja. */
export const YA_CANCELADA = 'Esta reserva ya está cancelada.';

export const hayLugarLibre = (c: Pick<ClaseEquipo, 'lugares'>) => c.lugares.some((l) => !l.reserva && !l.apartado);

export function pasoTrasClase(c: Pick<ClaseEquipo, 'lugares'> | null): PasoReservar {
  return !c ? 'clase' : hayLugarLibre(c) ? 'lugar' : 'llena';
}
export function primerPaso(p: { alumna: boolean; clase: Pick<ClaseEquipo, 'lugares'> | null }): PasoReservar {
  return p.alumna ? pasoTrasClase(p.clase) : 'buscar';
}

export function clasesParaReservar(clases: ClaseEquipo[]): ClaseEquipo[] {
  return clases.filter((c) => c.status === 'programada' && !c.terminada && c.acceso.reservar).sort((a, b) => a.time.localeCompare(b.time));
}

export function queDijo(message: string): QueDijo {
  if (message === LUGAR_GANADO) return 'ganado';
  if (message === CLASE_LLENA) return 'llena';
  if (/^No le quedan clases/.test(message)) return 'sin-clases';
  return 'otro';
}

/** `clase`: la que se volvió a leer tras el fallo. */
export function pasoTrasFallo(q: QueDijo, clase: Pick<ClaseEquipo, 'lugares'>): PasoReservar {
  if (q === 'sin-clases') return 'sin-clases';
  if (q === 'otro') return 'lugar';
  return hayLugarLibre(clase) ? 'lugar' : 'llena';
}

type ConLugares = Pick<ClaseEquipo, 'lugares'>;
/**
 * Qué hace la hoja con una reserva que no salió. Siempre se ve algo: otro paso o un error. `leida`: la clase vuelta a
 * leer tras «ganado» o «llena» (null si el servidor no la dio); `numero`: el lugar que se pidió; `soltar`: quita el elegido.
 * Al cambiarla de clase no hay «sin clases» (ni venderle ni elegir a otra): se dice lo que contestó el servidor.
 */
export function trasFallo<C extends ConLugares>(
  g: { q: QueDijo; message: string; leida: C | null },
  p: { clase: C; numero: number; cambiar: boolean },
): { paso: PasoReservar; clase: C; soltar: boolean; error: string | null } {
  if (g.q === 'ganado' || g.q === 'llena') {
    const clase = g.leida ?? p.clase;
    const paso = g.q === 'llena' && !g.leida ? 'llena' : pasoTrasFallo(g.q, clase);
    return { paso, clase, soltar: true, error: paso === 'lugar' ? textoGanado(p.numero) : null };
  }
  const paso = p.cambiar ? 'lugar' : pasoTrasFallo(g.q, p.clase);
  return { paso, clase: p.clase, soltar: false, error: paso === 'lugar' ? g.message : null };
}

/**
 * Tras un intento que no salió, ¿lo de atrás pudo quedar viejo? Sí, si no llegó respuesta (pudo guardarse) o si el servidor
 * dijo algo que la pantalla no sabía (el lugar ganado, la clase que ya no está). «Sin clases» no cambia nada, y tras un error
 * general del servidor volver a leer podría tumbar la pantalla.
 */
export const dejaViejo = (g: { tipo: 'sin-red' } | { tipo: 'fallo'; q: QueDijo; message: string }) => g.tipo === 'sin-red' || (g.q !== 'sin-clases' && g.message !== GENERIC_ERROR);

/** Una reserva que se mandó y de la que no llegó respuesta. `antes`: las que ella ya tenía en esa clase, como se veía al mandarla. */
export type Intento = { studentId: string; classId: string; reformerId: string; antes: string[] };
export const reservasDe = (c: ConLugares, studentId: string) => c.lugares.flatMap((l) => (l.reserva?.alumna.id === studentId ? [l.reserva.id] : []));

/**
 * La reserva que sí se guardó aunque se cortó la respuesta, en la clase vuelta a leer; o null. Es de ella, está en un lugar
 * que aquí se pidió y no es una que ya tuviera (las de `antes` y, al cambiarla, la que deja: `deja`). Una que hizo ella en
 * su app, en otro lugar, no cuenta.
 */
export function laQueSiQuedo(c: Pick<ClaseEquipo, 'id' | 'lugares'>, studentId: string, perdidos: Intento[], deja?: string): { bookingId: string; reformerNumber: number } | null {
  for (const { reserva, reformer } of c.lugares) {
    if (!reserva || reserva.alumna.id !== studentId || reserva.id === deja) continue;
    if (perdidos.some((i) => i.studentId === studentId && i.classId === c.id && i.reformerId === reformer.id && !i.antes.includes(reserva.id))) {
      return { bookingId: reserva.id, reformerNumber: reformer.number };
    }
  }
  return null;
}

/** Arriba de la hora, en el boleto: «Hoy, miércoles 9» o «Jueves 10» (p1-linea.js:280; p2-linea.js:348). */
export function diaDeLaClase(fecha: string, hoy: string): string {
  const [w, n] = [weekdayOf(fecha), Number(fecha.slice(8))];
  return fecha === hoy ? `Hoy, ${DIAS[w]} ${n}` : `${DIAS_TITULO[w]} ${n}`;
}

export const textoGanado = (n: number) => `Alguien acaba de tomar el lugar ${n}. Elige otro.`;
export const textoListo = (nombre: string, n: number, time: string) => `Listo. ${nombre} quedó en el lugar ${n} de ${laHora(time)}.`;
export function textoLugares(c: Pick<ClaseEquipo, 'lugares'>): string {
  const n = c.lugares.filter((l) => !l.reserva && !l.apartado).length;
  return n === 0 ? 'Llena' : n === 1 ? 'Queda 1 lugar' : `Quedan ${n} lugares`;
}

/*
 * Con `cambiar` («Cambiarla», de Alumnas; cambio aceptado 25), los textos del bloque 2 (`cambiarP`, p2-linea.js:334-352),
 * no los de reservar.
 */

/** El título de cada paso: con `cambiar`, «Cambiar a Sofía de clase» (:335) y «¿En qué lugar?» (:347). */
export function tituloDelPaso(paso: PasoReservar, cambiar: { nombre: string } | null): string {
  if (cambiar) return paso === 'clase' ? `Cambiar a ${cambiar.nombre} de clase` : paso === 'lugar' ? '¿En qué lugar?' : 'Cambiarla de clase';
  return paso === 'clase' ? '¿A qué clase?' : 'Reservar por una alumna';
}

/** El botón del lugar: con `cambiar`, «Pasarla al lugar 4» y «Cambiándola…» (:349). */
export function textoDelBoton(p: { cambiar: boolean; guardando: boolean; numero: number | null }): string {
  if (p.guardando) return p.cambiar ? 'Cambiándola…' : 'Reservando…';
  if (p.numero === null) return 'Elige un lugar';
  return p.cambiar ? `Pasarla al lugar ${p.numero}` : `Reservar en el lugar ${p.numero}`;
}

/** El «Listo» de cambiarla (:339). */
export const textoCambio = (nombre: string, n: number, time: string) => `Listo. ${nombre} pasó a ${laHora(time)}, lugar ${n}.`;

/** La clase donde ya está (su reserva ocupa uno de sus lugares): dice «Aquí está» y no se elige (:343). */
export const esSuClase = (c: Pick<ClaseEquipo, 'lugares'>, bookingId: string) => c.lugares.some((l) => l.reserva?.id === bookingId);

/** El cambio de antes, del que no llegó respuesta, sí se guardó, y no es la clase que se acaba de pedir: cuál fue. */
export function textoQuedoEnOtra(g: { dia: string; time: string; reformerNumber: number }, hoy: string): string {
  const dia = g.dia === hoy ? 'hoy' : `el ${DIAS[weekdayOf(g.dia)]} ${Number(g.dia.slice(8))}`;
  return `El cambio anterior sí se guardó: quedó ${dia} a ${laHora(g.time)}, lugar ${g.reformerNumber}.`;
}

const SIN_RED = 'Revisa tu internet y vuelve a intentar.';
/** Sin red (no llegó respuesta: `guardarReserva` da `sin-red`; cambio aceptado 26). Lo elegido se queda. */
export const textoSinRed = (cambiar: boolean) => `No se pudo ${cambiar ? 'cambiar' : 'reservar'}. ${SIN_RED}`;

/**
 * Si la hoja se cerró mientras guardaba y no salió, se dice en un aviso, con su nombre: «No se pudo reservar a Ivonne. Esta
 * clase está llena.». `message`: lo que dijo el servidor (sin «Elige otro.»: ya no hay dónde), o null sin red.
 */
export const textoNoQuedo = (cambiar: boolean, nombre: string, message: string | null) =>
  `No se pudo ${cambiar ? 'cambiar' : 'reservar'} a ${nombre}. ${message === null ? SIN_RED : message.replace(/ Elige otro\.$/, '')}`;
