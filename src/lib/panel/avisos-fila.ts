import { dayLabelShort, daysBetween, studioDate } from '@/lib/booking/time';
import type { NotificationView } from '@/lib/notifications/service';

/** Un aviso, ya listo para pintarse en el navegador (se puede mandar desde una acción: sin fechas). */
export type AvisoFila = { id: string; mensaje: string; cuando: string; sinLeer: boolean; quien: { nombre: string; foto: string | null } | null };

/**
 * Cuándo llegó un aviso (lista junta, duda 17): del día, «Hace 20 min» / «Hace 3 h» (nunca menos de un minuto: así no
 * hay un «Ahora» que la red no sepa fijar); del día anterior, «Ayer»; más viejo, «Lun 7 dic» («Dom 7 dic 2025» si es
 * de otro año). Hoy y ayer son días de Cancún (`studioDate`), no 24 h: a las 00:10, lo de las 23:50 ya es «Ayer».
 */
export function cuandoAviso(at: Date, ahora: Date): string {
  const dia = studioDate(at);
  const hoy = studioDate(ahora);
  const dias = daysBetween(dia, hoy);
  if (dias <= 0) {
    const min = Math.max(1, Math.floor((ahora.getTime() - at.getTime()) / 60_000));
    return min < 60 ? `Hace ${min} min` : `Hace ${Math.floor(min / 60)} h`;
  }
  if (dias === 1) return 'Ayer';
  const corto = dayLabelShort(dia);
  return dia.slice(0, 4) === hoy.slice(0, 4) ? corto : `${corto} ${dia.slice(0, 4)}`;
}

/** Los avisos en una sola lista (del más nuevo al más viejo, como llegan), sin títulos de día: cada uno con su tiempo. */
export function avisosDe(items: NotificationView[], ahora: Date, urlDeFoto: (key: string) => string): AvisoFila[] {
  return items.map((n) => ({
    id: n.id,
    mensaje: n.message,
    cuando: cuandoAviso(n.createdAt, ahora),
    sinLeer: !n.readAt,
    quien: n.actor ? { nombre: n.actor.name, foto: n.actor.photoKey ? urlDeFoto(n.actor.photoKey) : null } : null,
  }));
}

export const hayNuevos = (avisos: AvisoFila[]) => avisos.some((a) => a.sinLeer);
