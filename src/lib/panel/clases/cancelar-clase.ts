import { laHora } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { sinDetalle, textoDeFallo, yLesAvisamos } from './textos';

/* Cancelar una clase (spec 6.2; bloque 1, `cancelarP`). Solo lo que se dice; lo que se cancela lo decide el servidor. */

/** Falló el servidor: cancelar es todo o nada (una transacción), así que nadie recibió aviso (p1-linea.js:312). */
export const NO_SE_PUDO_CANCELAR_CLASE = 'No se pudo cancelar y nadie recibió aviso. Vuelve a intentar.';
/** No llegó respuesta: pudo haberse cancelado, así que aquí no se dice que nadie recibió aviso. */
export const SIN_RED_AL_CANCELAR_CLASE = 'No se pudo cancelar. Revisa tu internet y vuelve a intentar.';

/** Lo que guarda el servidor (`MOTIVO_MAX`, `src/lib/equipo/sesion.ts`). Lo usan cancelar una clase y cerrar un día. */
export const MAX_MENSAJE = 140;
/** En letras, como el servidor, no en las unidades de `maxLength`. */
export const contador = (texto: string) => `${[...texto].length} de ${MAX_MENSAJE}`;
export const cortarMensaje = (texto: string) => [...texto].slice(0, MAX_MENSAJE).join('');

/**
 * Las alumnas con lugar en la clase: se quedan sin ella, la recuperan y reciben el aviso. `lugares` solo trae las reservas
 * en pie (`HOLDING`: reservada, tomada y falta, `equipo/dia.ts`), las mismas que regresa y avisa `cancelClassInTx`. Las de
 * la lista de espera no tienen lugar: su fila se cierra sin avisos (regla 10).
 */
export const alumnasConLugar = (c: Pick<ClaseEquipo, 'lugares'>) => c.lugares.filter((l) => l.reserva !== null).length;

/** «Listo. Se canceló la clase de las 8:00 AM y les avisamos a las 2 alumnas.» */
export const textoListoCancelarClase = (time: string, avisadas: number) => `Listo. Se canceló la clase de ${laHora(time)}${yLesAvisamos(avisadas)}.`;

/** Lo que dice `cancelClass` (`src/lib/booking/class-cancel.ts`) si ya no estaba en pie. */
export const yaEstabaCancelada = (r: { message: string } | null) => r?.message === 'Esta clase ya estaba cancelada.';

/** El error de la hoja: el del servidor si dice qué pasó; si no, el de la hoja. `null`: no llegó respuesta (sin red). */
export const errorAlCancelarClase = (r: { message: string } | null) => (r ? textoDeFallo(r, NO_SE_PUDO_CANCELAR_CLASE) : SIN_RED_AL_CANCELAR_CLASE);

/** El aviso si cerraron la hoja mientras guardaba: dice de qué clase habla, porque la hoja ya no está. */
export function noSeCancelo(r: { message: string } | null, time: string): string {
  if (yaEstabaCancelada(r)) return `La clase de ${laHora(time)} ya estaba cancelada.`;
  const no = `No se pudo cancelar la clase de ${laHora(time)}`;
  if (!r) return `${no}. Revisa tu internet y vuelve a intentar.`;
  return sinDetalle(r.message) ? `${no} y nadie recibió aviso. Vuelve a intentar.` : `${no}. ${r.message}`;
}
