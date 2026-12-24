import { CODIGOS_DEL_DIA, DEMASIADOS_CODIGOS, YA_VARIOS_HOY } from '@/lib/alumna/auth-messages';
import { studioDate, studioTime } from '@/lib/booking/time';
import { timeLabel } from '@/lib/dates';
import type { TopeDeCodigo } from '@/lib/topes-correo';

/**
 * El código y el mensaje de cada tope de códigos de la alumna. El del día se escribe aquí, con la hora del servidor: desde
 * cuándo puede pedir otro (acceso, página 4, grupo 3). Es igual para cualquier correo.
 */
export function errorDeTope(tope: TopeDeCodigo, now = new Date()): { code: string; message: string } {
  if (tope.cual === '15min') return { code: DEMASIADOS_CODIGOS, message: 'Demasiados códigos' };
  const manana = studioDate(tope.hasta) !== studioDate(now) ? 'mañana, ' : '';
  return { code: CODIGOS_DEL_DIA, message: `${YA_VARIOS_HOY} Pide otro ${manana}después de las ${timeLabel(studioTime(tope.hasta))}.` };
}
