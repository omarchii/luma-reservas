import { studioTime, timeLabel } from '@/lib/booking/time';
import { diaConNumero } from '@/lib/fechas-es';

/*
 * Los textos de los avisos que Caja le deja a la alumna (3c). S9 solo trae cómo se nombra una clase; los de vender, anular
 * y cambiar van aquí con S8.
 */

/** «jueves 10, 9:00 AM»: siempre el día, porque se queda escrito en la campana. */
export const cuandoEsLaClase = (c: { localDate: string; startsAt: Date }): string => `${diaConNumero(c.localDate)}, ${timeLabel(studioTime(c.startsAt))}`;
