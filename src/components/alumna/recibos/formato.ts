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

/**
 * La hora de un recibo («9:12 AM», Cancún), solo si cae en el día que guardó (`snapshot.fecha`); si no, o sin hora, null y
 * el recibo dice solo su día. Defensa de las piezas compartidas (pantalla, PDF y correo): la foto guarda el día del cobro y
 * la hora puede venir de otro momento (un cobro de las 23:50 avisado a las 00:10 diría «1 dic, 12:10 AM» con fecha del 30).
 */
export function horaDelRecibo(fecha: string, hora: Date | null | undefined): string | null {
  return hora && studioDate(hora) === fecha ? timeLabel(studioTime(hora)) : null;
}

/** «30 nov 2026, 9:12 AM» con el día guardado y su hora (`horaDelRecibo`); sin hora de ese día, «30 nov 2026». */
export function fechaDelRecibo(fecha: string, hora: Date | null | undefined): string {
  const h = horaDelRecibo(fecha, hora);
  return h ? `${fechaCorta(fecha)}, ${h}` : fechaCorta(fecha);
}

/** Centavos → «$2,100.00» (el recibo lleva centavos; la lista, no). */
export function conCentavos(cents: number): string {
  return `$${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100)}`;
}
