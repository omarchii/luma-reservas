import { MONTHS, daysBetween, studioDate, weekdayOf } from '@/lib/booking/time';

const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** «Ahora», «Hace 3 min», «Hace 5 h» (el mismo día), «Ayer», «Sáb 28» (menos de 7 días) o «3 oct» (`avisosDe` del diseño). */
export function cuandoLlego(at: Date, now: Date): string {
  const min = Math.floor((now.getTime() - at.getTime()) / 60_000);
  const dia = studioDate(at);
  const dias = daysBetween(dia, studioDate(now));
  if (dias === 0) return min < 1 ? 'Ahora' : min < 60 ? `Hace ${min} min` : `Hace ${Math.floor(min / 60)} h`;
  if (dias === 1) return 'Ayer';
  const [, m, d] = dia.split('-').map(Number);
  return dias < 7 ? `${DIAS_CORTOS[weekdayOf(dia)]} ${d}` : `${d} ${MONTHS[m - 1]}`;
}

export type IconoAviso = 'reloj' | 'boleto' | 'cal' | 'check' | 'copo' | 'capas' | 'estrella' | 'campana';

const ICONOS: Record<string, IconoAviso> = {
  recordatorio: 'reloj',
  lugar_liberado: 'boleto',
  lugar_para_todas: 'boleto',
  lugar_cambiado: 'boleto',
  tiempo_acabado: 'reloj',
  clase_cancelada: 'cal',
  reserva_cancelada: 'cal',
  clase_movida: 'cal',
  coach_cambiada: 'cal',
  espera_movida: 'cal',
  reserva_hecha: 'check',
  reserva_cambiada: 'check',
  pausa_aceptada: 'copo',
  pausa_no_aceptada: 'copo',
  paquete_vence: 'capas',
  pocas_clases: 'capas',
  meta: 'estrella',
  // La campana, hasta que tenga dibujo propio.
  textos_cambiaron: 'campana',
};

/** El ícono de línea de cada aviso (`avFila` con `iconF: 'punto'`). */
export const iconoDe = (kind: string): IconoAviso => ICONOS[kind] ?? 'campana';

/** «1 nuevo», «2 nuevos»: el número de la página, del panel de la campana y del nombre de la campana. */
export const cuantosNuevos = (n: number): string => `${n} ${n === 1 ? 'nuevo' : 'nuevos'}`;

/** «Te quedan 27 min para tomarlo» mientras la oferta siga en pie (minutos hacia arriba). */
export function quedaParaTomarlo(hasta: Date | null, now: Date): string | null {
  if (!hasta) return null;
  const ms = hasta.getTime() - now.getTime();
  if (ms <= 0) return null;
  const min = Math.ceil(ms / 60_000);
  return min === 1 ? 'Te queda 1 min para tomarlo' : `Te quedan ${min} min para tomarlo`;
}
