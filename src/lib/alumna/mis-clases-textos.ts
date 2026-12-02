import type { CancelKind } from '@/lib/booking/decide';
import { dayLabelShort } from '@/lib/booking/time';

/*
 * Los textos de Mis clases, Tu camino y congelar que dependen de datos. Puro: sin base ni servidor.
 * Salen de los prototipos del 24 de noviembre (`cel2` y `app`) hasta que Fable los redibuje.
 */

const HOUR = 3_600_000;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export type CancelDialog = { eyebrow: string; title: string; body: string; confirm: string; keep: string };

/** La ventana de cancelar (`cancelar` de `cel2`): cambia si todavía regresa la clase o ya no. */
export function cancelDialog(kind: Exclude<CancelKind, 'ya_empezo'>, startsAt: Date, now: Date, cancelarHoras: number): CancelDialog {
  if (kind === 'a_tiempo') {
    return {
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      body: `Faltan más de ${cancelarHoras} horas, así que la clase regresa a tu paquete.`,
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
    };
  }
  // Hacia abajo (lectura 19): con 5 h 31 min, «Faltan 5 h», que no choca con «menos de 6 horas».
  const h = Math.floor((startsAt.getTime() - now.getTime()) / HOUR);
  return {
    eyebrow: h < 1 ? 'Falta menos de 1 h para tu clase' : `${h === 1 ? 'Falta' : 'Faltan'} ${h} h para tu clase`,
    title: '¿Segura que quieres cancelarla?',
    body: `Ya faltan menos de ${cancelarHoras} horas, así que esta clase sí se usa de tu paquete. Si puedes venir, aquí te esperamos.`,
    confirm: 'Sí, cancelarla',
    keep: 'Mejor sí voy',
  };
}

/** El aviso de abajo al cancelar: «Cancelaste tu clase del jue 26 nov. La clase regresó a tu paquete.» */
export function cancelToast(kind: 'a_tiempo' | 'tarde', date: string): string {
  return `Cancelaste tu clase del ${lower(dayLabelShort(date))}.${kind === 'a_tiempo' ? ' La clase regresó a tu paquete.' : ''}`;
}

/** El aviso de abajo al cambiar de lugar. */
export function lugarToast(reformer: number): string {
  return `Listo: ahora tienes el lugar ${reformer}.`;
}
