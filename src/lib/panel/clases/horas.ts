import { reservaCerrada } from '@/lib/booking/decide';
import { HORAS_PARA_ABRIR, chocaEnElDia } from '@/lib/booking/huecos';
import { studioInstant, timeLabel } from '@/lib/booking/time';

/*
 * La tira de horas de «Agregar una clase» y «Mover la clase» (bloque 8, puntos 8 a 10; D-65): las 16 horas en punto de
 * 6:00 AM a 9:00 PM, cada una libre o tachada con su motivo (para el ratón y el lector de pantalla). Pura: la usa el
 * servidor para el cuadro de agregar (`cuadroAbrirClase`) y la pantalla para mover (con su reloj).
 */

/** Por qué no se puede: otra clase se encimaría, ya pasó o ya cerró su reserva, o (al mover) es la hora que ya tiene. */
export type PorQueNo = 'hay_clase' | 'paso' | 'la_de_hoy';
export const POR_QUE_NO: Readonly<Record<PorQueNo, string>> = { hay_clase: 'ya hay clase', paso: 'ya pasó', la_de_hoy: 'es la hora que tiene hoy' };

export type HoraDeTira = {
  /** "06:00" … "21:00". */
  time: string;
  libre: boolean;
  /** `null` si está libre. */
  porque: PorQueNo | null;
};

type EnPie = { startsAt: Date; durationMinutes: number };

export type ParaLaTira = {
  fecha: string;
  /** Lo que duraría la clase a esa hora. */
  duracion: number;
  /** Las clases en pie de ese día, sin la que se mueve (un solo salón). */
  enPie: readonly EnPie[];
  ahora: Date;
  /** Las reglas de reserva: la hora que ya cerró su reserva se tacha, como en «Agregar una clase» (`reservaCerrada`). */
  cierraMinutos: number;
  /** Solo al mover: la hora que la clase tiene hoy. */
  laDeHoy?: string;
  /** Las que el servidor rechazó después de leer: otra clase a esa hora (`tomadas`) o ya pasó o cerró (`pasadas`). */
  tomadas?: ReadonlySet<string>;
  pasadas?: ReadonlySet<string>;
};

/** Las 16 horas, en orden. Si hay más de un motivo, manda la hora de hoy; luego «ya pasó»; luego «ya hay clase». */
export function horasDeTira(p: ParaLaTira): HoraDeTira[] {
  return HORAS_PARA_ABRIR.map((time) => {
    const porque: PorQueNo | null =
      time === p.laDeHoy
        ? 'la_de_hoy'
        : p.pasadas?.has(time) || reservaCerrada(studioInstant(p.fecha, time), p.ahora, p)
          ? 'paso'
          : p.tomadas?.has(time) || chocaEnElDia(p.enPie, p.fecha, time, p.duracion)
            ? 'hay_clase'
            : null;
    return { time, libre: porque === null, porque };
  });
}

/**
 * La hora que la tira de celular pone al centro al abrir (bloque 8, vuelta 3): la elegida; sin ella, la que pide la hoja
 * (al mover, la que la clase tiene hoy, aunque vaya tachada); sin ella, la primera que se puede elegir (al agregar hoy, no
 * las que ya pasaron). `null`: ninguna se puede.
 */
export const horaAlCentro = (horas: readonly Pick<HoraDeTira, 'time' | 'libre'>[], elegida: string | null, centro?: string | null) =>
  elegida ?? centro ?? horas.find((h) => h.libre)?.time ?? null;

/** El motivo en palabras, para el ratón (`title`); `null` si está libre. */
export const porQueNo = (h: HoraDeTira) => (h.porque === null ? null : POR_QUE_NO[h.porque]);

/** Lo que oye el lector: «7:00 PM» o «8:00 AM, ya pasó». */
export const etiquetaDeTira = (h: HoraDeTira) => (h.porque === null ? timeLabel(h.time) : `${timeLabel(h.time)}, ${POR_QUE_NO[h.porque]}`);

/** La pastilla, como la tira de días: AM o PM arriba y la hora abajo («7:00»), con el formato de `timeLabel`. */
export function pastilla(time: string): { arriba: 'AM' | 'PM'; abajo: string } {
  const [abajo, arriba] = timeLabel(time).split(' ');
  return { arriba: arriba as 'AM' | 'PM', abajo };
}
