import { timeOf } from '@/lib/settings/hours';
import { studioInstant } from './time';

/*
 * Las horas de abrir una clase y los huecos de un día (spec del panel, sección 6.2 y lectura 3; D-50, bloque 6). Una clase
 * se abre a cualquier hora en punto de 6:00 AM a 9:00 PM: el horario de siempre es una ayuda, no un límite, y el horario
 * de atención del estudio (Estudio) ya no cuenta aquí. Un hueco es una hora de siempre de ese día en que no hay clase.
 * Funciones puras: quien llama lee las clases en pie, las horas de siempre y la duración.
 */

const MIN = 60_000;
export const FUERA_DE_HORA = 'Elige una hora en punto de 6:00 AM a 9:00 PM.';
/** Las horas en que se abre una clase, en orden: "06:00" … "21:00" (la última empieza a las 9:00 PM). */
export const HORAS_PARA_ABRIR: readonly string[] = Object.freeze(Array.from({ length: 16 }, (_, i) => timeOf((6 + i) * 60)));
export const esHoraParaAbrir = (time: string): boolean => HORAS_PARA_ABRIR.includes(time);

type EnPie = { startsAt: Date; durationMinutes: number };

/** Si una clase de `duracion` minutos que empieza a `time` de `date` se encima con alguna de `clases` (un solo salón). */
export function chocaEnElDia(clases: readonly EnPie[], date: string, time: string, duracion: number): boolean {
  const inicio = studioInstant(date, time).getTime();
  const fin = inicio + duracion * MIN;
  return clases.some((c) => c.startsAt.getTime() < fin && c.startsAt.getTime() + c.durationMinutes * MIN > inicio);
}

/**
 * Las horas de siempre de `fecha` (lectura 3): las que el horario de siempre vigente le da a esa fecha; si no le da
 * ninguna (el domingo, o un día sin turnos), las de toda la semana que trae `porFecha` (lo que da `horasPara` de lunes a
 * domingo). Sin repetir y en orden.
 */
export function horasDeSiempre(porFecha: ReadonlyMap<string, readonly { startTime: string }[]>, fecha: string): string[] {
  const propias = porFecha.get(fecha) ?? [];
  const de = propias.length > 0 ? propias : [...porFecha.values()].flat();
  return [...new Set(de.map((h) => h.startTime))].sort();
}

/**
 * Los huecos: de las horas de siempre (`horasDeSiempre`), las que son hora para abrir y en las que una clase de `duracion`
 * minutos no se encima con ninguna de `clases` (las en pie de ese día, de todas las coaches; una cancelada deja su hora
 * libre). En orden. No quita las horas que ya pasaron o ya no se reservan: eso lo hace quien llama, con su `now`.
 */
export function huecosDelDia(deSiempre: readonly string[], clases: readonly EnPie[], date: string, duracion: number): string[] {
  return deSiempre.filter((t) => esHoraParaAbrir(t) && !chocaEnElDia(clases, date, t, duracion));
}
