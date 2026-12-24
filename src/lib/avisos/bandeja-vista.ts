import { relojTexto, relojVozFrase, segundosRestantes } from '@/lib/alumna/espera-textos';
import { MONTHS, daysBetween, studioDate, weekdayOf } from '@/lib/booking/time';
import { DIAS_ABREV as DIAS_CORTOS } from '@/lib/fechas-es';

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

export type IconoAviso = 'reloj' | 'boleto' | 'cal' | 'check' | 'copo' | 'capas' | 'estrella' | 'campana' | 'tarjeta' | 'info';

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
  // La compra (P5 del dibujo de la compra, punto 15): «Tu pago quedó» con la tarjeta; «Tu pago sí pasó», con la información.
  compra_lista: 'tarjeta',
  compra_sin_lugar: 'info',
  compra_sin_entregar: 'info',
};

/** El ícono de línea de cada aviso (`avFila` con `iconF: 'punto'`). */
export const iconoDe = (kind: string): IconoAviso => ICONOS[kind] ?? 'campana';

/** «1 nuevo», «2 nuevos»: lo dice el nombre de la campana. En la página y en el panel basta el punto de cada aviso (D-63). */
export const cuantosNuevos = (n: number): string => `${n} ${n === 1 ? 'nuevo' : 'nuevos'}`;

/**
 * Lo que le queda a la oferta mientras siga en pie (D-63): el reloj solo, «26:41» (con 100 minutos o más, «3 h 7 min»,
 * como la ventana), y la frase entera para el lector de pantalla.
 */
export function quedaParaTomarlo(hasta: Date | null, now: Date): { reloj: string; voz: string } | null {
  const seg = hasta ? segundosRestantes(hasta.toISOString(), now.getTime()) : 0;
  return seg > 0 ? { reloj: relojTexto(seg), voz: relojVozFrase(seg) } : null;
}
