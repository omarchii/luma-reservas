import { minutesOf, timeOf, type Turno as TurnoAtencion } from '@/lib/settings/hours';
import { studioInstant } from './time';

/*
 * Los huecos de un día (spec del panel, lectura 3): una hora del horario de atención del estudio (Estudio, `horario`) en
 * la que no hay clase. Funciones puras: quien llama lee el horario de atención, las clases en pie y la duración.
 */

const MIN = 60_000;

/** Si una clase de `duracion` minutos que empieza a `time` cabe entera en alguno de los turnos de atención de ese día. */
export function cabeEnAtencion(atencion: readonly TurnoAtencion[], time: string, duracion: number): boolean {
  const inicio = minutesOf(time);
  // `minutesOf('24:00')` es 1440: un turno que cierra a medianoche deja acabar a las 24:00.
  return atencion.some(([abre, cierra]) => minutesOf(abre) <= inicio && inicio + duracion <= minutesOf(cierra));
}

/**
 * Las horas en punto de ese día en las que cabe una clase de `duracion` minutos dentro del horario de atención y sin
 * encimarse con ninguna de `clases` (las en pie de ese día, de todas las coaches: un solo salón; una cancelada deja su
 * hora libre). En orden. No quita las horas que ya pasaron: eso lo hace quien llama, con su `now`.
 */
export function huecosDelDia(
  atencion: readonly TurnoAtencion[],
  clases: readonly { startsAt: Date; durationMinutes: number }[],
  date: string,
  duracion: number,
): string[] {
  const out: string[] = [];
  for (let h = 0; h < 24; h++) {
    const time = timeOf(h * 60);
    if (!cabeEnAtencion(atencion, time, duracion)) continue;
    const inicio = studioInstant(date, time).getTime();
    const fin = inicio + duracion * MIN;
    if (clases.some((c) => c.startsAt.getTime() < fin && c.startsAt.getTime() + c.durationMinutes * MIN > inicio)) continue;
    out.push(time);
  }
  return out;
}
