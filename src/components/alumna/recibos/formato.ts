import { dayMonth, studioDate, studioTime, timeLabel } from '@/lib/booking/time';

/*
 * Fechas y montos de Pagos y recibos como los escribe el dibujo (`mas-3e-p.js`). Siempre con lo guardado (la fecha de la
 * venta o la hora en que se emitió el recibo), nunca con la de hoy.
 */

/** "2026-11-30" → «30 nov 2026». */
export function fechaCorta(fecha: string): string {
  return `${dayMonth(fecha)} ${fecha.slice(0, 4)}`;
}

/** Un instante → «30 nov 2026, 9:12 AM» (hora de Cancún). */
export function fechaYHora(d: Date): string {
  return `${fechaCorta(studioDate(d))}, ${timeLabel(studioTime(d))}`;
}

/** Centavos → «$2,100.00» (el recibo lleva centavos; la lista, no). */
export function conCentavos(cents: number): string {
  return `$${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100)}`;
}
