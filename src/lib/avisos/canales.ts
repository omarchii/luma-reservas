import type { NoticeKind } from '@/lib/booking/notices';

/** Los interruptores de la alumna: por dónde (correo, app) y de qué (spec, sección 7). */
export type NoticePrefs = { email: boolean; app: boolean; recordatorio: boolean; lugar: boolean; paquete: boolean };

/** Sin fila, todo encendido. */
export const DEFAULT_PREFS: Readonly<NoticePrefs> = Object.freeze({ email: true, app: true, recordatorio: true, lugar: true, paquete: true });

/** El interruptor de «De qué» que apaga un aviso. null: solo lo apagan los de canal. */
export type NoticeType = 'recordatorio' | 'lugar' | 'paquete';

/** Por correo: siempre, solo si no le llegó al celular (respaldo), o nunca (lectura 18). */
export type EmailMode = 'siempre' | 'respaldo' | 'no';

type ChannelRow = { email: EmailMode; app: boolean; type: NoticeType | null };

/**
 * La tabla de la sección 7 de la spec, con lo decidido el 2026-12-01 (lectura 18 del plan del 2e): la reserva no va
 * por correo, y el correo es de respaldo salvo en lo importante y raro. El código para entrar no está: no es un aviso.
 * Desde la primera crítica del panel (F8, aprobado el 2026-12-15), por correo solo van el recordatorio y lo que le pasa a
 * su clase (cambió de hora, la cancelamos, cancelamos su reserva). Los demás siguen en la app y en el celular, sin correo,
 * tampoco de respaldo. Desde R23 todos los avisos de la campana salen también como aviso emergente (`app: true`).
 */
export const CHANNELS: Readonly<Record<NoticeKind, ChannelRow>> = Object.freeze({
  // R23 (2026-12-20): todo aviso de la campana de la alumna sale también como aviso emergente, sin correo.
  reserva_hecha: { email: 'no', app: true, type: null },
  reserva_cambiada: { email: 'no', app: true, type: null },
  recordatorio: { email: 'respaldo', app: true, type: 'recordatorio' },
  lugar_liberado: { email: 'no', app: true, type: 'lugar' },
  lugar_para_todas: { email: 'no', app: true, type: 'lugar' },
  tiempo_acabado: { email: 'no', app: true, type: 'lugar' },
  clase_cancelada: { email: 'siempre', app: true, type: null },
  // El equipo canceló su reserva (casos de Fable del panel, 2): como «El estudio canceló tu clase», importante y raro.
  reserva_cancelada: { email: 'siempre', app: true, type: null },
  clase_movida: { email: 'siempre', app: true, type: null },
  coach_cambiada: { email: 'no', app: true, type: null },
  // Un reformer salió de uso y su reserva pasó a otro (decisión 12 del plan de la 2b): como «Cambió tu coach».
  lugar_cambiado: { email: 'no', app: true, type: null },
  espera_movida: { email: 'no', app: true, type: null },
  // El equipo la anotó en una lista (3c, S9).
  espera_anotada: { email: 'no', app: true, type: null },
  pausa_aceptada: { email: 'no', app: true, type: null },
  pausa_no_aceptada: { email: 'no', app: true, type: null },
  paquete_vence: { email: 'no', app: true, type: 'paquete' },
  pocas_clases: { email: 'no', app: true, type: 'paquete' },
  meta: { email: 'no', app: true, type: null },
  // Campana y aviso emergente (R23): entra sin entregar y lo manda la vuelta de envíos (src/lib/equipo/textos.ts).
  textos_cambiaron: { email: 'no', app: true, type: null },
  // Campana y aviso emergente, si Gerencia lo pide al cambiar la regla (R23): entra sin entregar (src/lib/equipo/politicas.ts).
  regla_cambia: { email: 'no', app: true, type: null },
  // La compra en línea (spec 3b §6.7), «solo los de canal». `compra_lista` no va por correo: ya va el recibo.
  compra_lista: { email: 'no', app: true, type: null },
  compra_sin_lugar: { email: 'siempre', app: true, type: null },
  compra_sin_entregar: { email: 'siempre', app: true, type: null },
});

/** Qué toca en un canal: mandarlo, está apagado (canal o tipo) o ese aviso no va por ahí. */
export type Decision = 'enviar' | 'apagado' | 'no_aplica';
/** Cómo terminó un aviso por un canal. `vencido`: ya no servía cuando tocaba mandarlo. */
export type NoticeResult = 'enviado' | 'fallo' | 'apagado' | 'no_aplica' | 'vencido';
/** Por correo, además: `no_hizo_falta` (era de respaldo y le llegó al celular). */
export type EmailResult = NoticeResult | 'no_hizo_falta';
/** Por la app, además: `sin_aparato` (no hay aparato con permiso, o el servidor no tiene llaves VAPID). */
export type PushResult = NoticeResult | 'sin_aparato';

const isKind = (k: string): k is NoticeKind => Object.hasOwn(CHANNELS, k);

/**
 * Un aviso sale por un canal si la tabla lo marca, el canal está encendido y su tipo también (spec, sección 7).
 * `backup`: el correo solo sale si no le llegó al celular; eso lo decide deliverOne al mandar (tarea 9).
 */
export function channelsFor(kind: string, prefs: NoticePrefs): { email: Decision; push: Decision; backup: boolean } {
  if (!isKind(kind)) return { email: 'no_aplica', push: 'no_aplica', backup: false };
  const row = CHANNELS[kind];
  const typeOn = row.type === null || prefs[row.type];
  const decide = (inTable: boolean, channelOn: boolean): Decision => (!inTable ? 'no_aplica' : channelOn && typeOn ? 'enviar' : 'apagado');
  return { email: decide(row.email !== 'no', prefs.email), push: decide(row.app, prefs.app), backup: row.email === 'respaldo' };
}

/** El botón del correo, según a dónde lleva el aviso. */
export function noticeButton(href: string): string {
  if (href.startsWith('/clase/')) return 'Ver la clase';
  if (href === '/mis-clases/camino') return 'Ver tu camino';
  if (href.startsWith('/mis-clases')) return 'Ver mis clases';
  if (href.startsWith('/paquetes')) return 'Ver paquetes';
  return 'Abrir LÜMA';
}

export type PushUrgency = 'very-low' | 'low' | 'normal' | 'high';
/** Lo que se le entrega al servicio de push. `payload` es lo que lee el service worker (src/lib/alumna/service-worker.ts). */
export type PushMessage = { payload: string; ttl: number; urgency: PushUrgency; topic?: string };

type PushNotice = { id: string; kind: string; title: string; body: string; href: string; dedupeKey: string };

const DAY_S = 86_400;

/**
 * El mensaje push de un aviso (lectura 10). Vive hasta `until` (de 1 minuto a 1 día). La oferta de la lista de espera
 * lleva un Topic y una etiqueta propios: «Se acabó el tiempo» reemplaza a «Se liberó tu lugar» si este no ha llegado.
 * «Se liberó un lugar» (para todas) va con urgencia alta pero sin Topic: cada uno es otro lugar y no reemplaza al anterior.
 */
export function pushMessage(n: PushNotice, until: Date, now: Date, unread: number): PushMessage {
  const ttl = Math.max(60, Math.min(DAY_S, Math.floor((until.getTime() - now.getTime()) / 1000)));
  const offer = n.kind === 'lugar_liberado' || n.kind === 'tiempo_acabado';
  // La clave es "liberado:<fila>:<ofrecida>" o "tiempo:<fila>": la misma fila de espera. Su uuid sin guiones son 32 caracteres.
  const topic = offer ? (n.dedupeKey.split(':')[1] ?? '').replace(/-/g, '').slice(0, 32) || undefined : undefined;
  return {
    payload: JSON.stringify({ title: n.title, body: n.body, href: n.href, tag: topic ? `oferta-${topic}` : n.id, unread }),
    ttl,
    urgency: n.kind === 'lugar_liberado' || n.kind === 'lugar_para_todas' ? 'high' : 'normal',
    topic,
  };
}
