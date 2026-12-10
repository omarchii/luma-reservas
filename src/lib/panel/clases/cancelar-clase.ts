import { laHora } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { sinDetalle, textoDeFallo, yLesAvisamos } from './textos';

/* Cancelar una clase (spec 6.2; bloque 1, `cancelarP`). Solo lo que se dice; lo que se cancela lo decide el servidor. */

/** Falló el servidor: cancelar es todo o nada (una transacción), así que nadie recibió aviso (p1-linea.js:312). */
export const NO_SE_PUDO_CANCELAR_CLASE = 'No se pudo cancelar y nadie recibió aviso. Vuelve a intentar.';
/** Falló el servidor, pero un intento de antes se quedó sin respuesta: ese pudo haberles avisado. */
export const NO_SE_PUDO_SIN_SABER = 'No se pudo cancelar. Vuelve a intentar.';
/** No llegó respuesta: pudo haberse cancelado, así que aquí no se dice que nadie recibió aviso. */
export const SIN_RED_AL_CANCELAR_CLASE = 'No se pudo cancelar. Revisa tu internet y vuelve a intentar.';

/** Lo que guarda el servidor (`MOTIVO_MAX`, `src/lib/equipo/sesion.ts`). Lo usan cancelar una clase y cerrar un día. */
export const MAX_MENSAJE = 140;
/** En letras, como el servidor, no en las unidades de `maxLength`. */
export const contador = (texto: string) => `${[...texto].length} de ${MAX_MENSAJE}`;
export const cortarMensaje = (texto: string) => [...texto].slice(0, MAX_MENSAJE).join('');

/**
 * Las alumnas con lugar en la clase: las que se quedan sin ella. `lugares` solo trae las reservas en pie (`HOLDING`: reservada,
 * tomada y falta, `equipo/dia.ts`). A quiénes se avisa si se cancela, y qué les regresa, lo dice `ClaseEquipo.siSeCancela`: pueden
 * ser más (la que canceló tarde). Las de la lista de espera no cuentan: su fila se cierra sin avisos (regla 10).
 */
export const alumnasConLugar = (c: Pick<ClaseEquipo, 'lugares'>) => c.lugares.filter((l) => l.reserva !== null).length;

/**
 * A quiénes se les avisa. Si todas tienen lugar, el número ya está arriba; si alguna había cancelado tarde, se dice el total y
 * por qué son más. `null`: no hay a quién avisar.
 */
export function textoAvisamos(conLugar: number, total: number): string | null {
  if (total === 0) return null;
  if (conLugar === 0) return total === 1 ? 'Le avisamos a la que canceló tarde.' : `Les avisamos a las ${total} que cancelaron tarde.`;
  const tarde = total - conLugar;
  if (tarde <= 0) return `${total === 1 ? 'Le' : 'Les'} avisamos en su app y por correo.`;
  return `Les avisamos a las ${total}, también a ${tarde === 1 ? 'la que canceló' : 'las que cancelaron'} tarde.`;
}

/** «Listo. Se canceló la clase de las 8:00 AM y les avisamos a las 2 alumnas.» */
export const textoListoCancelarClase = (time: string, avisadas: number) => `Listo. Se canceló la clase de ${laHora(time)}${yLesAvisamos(avisadas)}.`;

/** Lo que dice `cancelClass` (`src/lib/booking/class-cancel.ts`) si ya no estaba en pie. */
export const yaEstabaCancelada = (r: { message: string } | null) => r?.message === 'Esta clase ya estaba cancelada.';

/**
 * El error de la hoja: el del servidor si dice qué pasó; si no, el de la hoja. `null`: no llegó respuesta (sin red). `perdido`: un
 * intento de antes se quedó sin respuesta, así que ya no se sabe si nadie recibió aviso.
 */
export const errorAlCancelarClase = (r: { message: string } | null, perdido = false) =>
  r ? textoDeFallo(r, perdido ? NO_SE_PUDO_SIN_SABER : NO_SE_PUDO_CANCELAR_CLASE) : SIN_RED_AL_CANCELAR_CLASE;

/** El aviso si cerraron la hoja mientras guardaba: dice de qué clase habla, porque la hoja ya no está. */
export function noSeCancelo(r: { message: string } | null, time: string, perdido = false): string {
  if (yaEstabaCancelada(r)) return `La clase de ${laHora(time)} ya estaba cancelada.`;
  const no = `No se pudo cancelar la clase de ${laHora(time)}`;
  if (!r) return `${no}. Revisa tu internet y vuelve a intentar.`;
  if (!sinDetalle(r.message)) return `${no}. ${r.message}`;
  return perdido ? `${no}. Vuelve a intentar.` : `${no} y nadie recibió aviso. Vuelve a intentar.`;
}
