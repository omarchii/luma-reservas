import { describe, expect, it } from 'vitest';
import { CHANNELS, DEFAULT_PREFS, channelsFor, noticeButton, pushMessage } from '@/lib/avisos/canales';
import { notices, type NoticeKind } from '@/lib/booking/notices';
import { studioInstant as at } from '@/lib/booking/time';
import { MAX_MENSAJE } from '@/lib/panel/clases/cancelar-clase';

const todo = DEFAULT_PREFS;

describe('por dónde sale cada aviso (spec, sección 7, y lectura 18)', () => {
  it.each<[NoticeKind, string, string, boolean]>([
    ['reserva_hecha', 'no_aplica', 'enviar', false],
    ['reserva_cambiada', 'no_aplica', 'enviar', false],
    ['recordatorio', 'enviar', 'enviar', true],
    ['lugar_liberado', 'no_aplica', 'enviar', false],
    ['lugar_para_todas', 'no_aplica', 'enviar', false],
    ['tiempo_acabado', 'no_aplica', 'enviar', false],
    ['clase_cancelada', 'enviar', 'enviar', false],
    ['reserva_cancelada', 'enviar', 'enviar', false],
    ['clase_movida', 'enviar', 'enviar', false],
    ['coach_cambiada', 'no_aplica', 'enviar', false],
    ['lugar_cambiado', 'no_aplica', 'enviar', false],
    ['espera_movida', 'no_aplica', 'enviar', false],
    ['espera_anotada', 'no_aplica', 'enviar', false],
    ['pausa_aceptada', 'no_aplica', 'enviar', false],
    ['pausa_no_aceptada', 'no_aplica', 'enviar', false],
    ['paquete_vence', 'no_aplica', 'enviar', false],
    ['pocas_clases', 'no_aplica', 'enviar', false],
    ['meta', 'no_aplica', 'enviar', false],
    ['textos_cambiaron', 'no_aplica', 'enviar', false],
    ['regla_cambia', 'no_aplica', 'enviar', false],
    ['compra_lista', 'no_aplica', 'enviar', false],
    ['compra_sin_lugar', 'enviar', 'enviar', false],
    ['compra_sin_entregar', 'enviar', 'enviar', false],
  ])('%s: correo %s, app %s, correo solo de respaldo %s', (kind, email, push, backup) => {
    expect(channelsFor(kind, todo)).toEqual({ email, push, backup });
  });

  it('por correo solo van el recordatorio y los cambios de su clase (crítica del panel, F8), y lo pagado que salió mal (spec 3b §6.7)', () => {
    const porCorreo = (Object.keys(CHANNELS) as NoticeKind[]).filter((k) => CHANNELS[k].email !== 'no').sort();
    // La spec 3b (aprobada el 2026-12-16, después de F8) manda por correo los dos de la compra en línea que dicen que lo
    // pagado no quedó como debía: pagó y no hubo lugar, o pagó y no se entregó. `compra_lista` no: ya va el recibo.
    expect(porCorreo).toEqual(['clase_cancelada', 'clase_movida', 'compra_sin_entregar', 'compra_sin_lugar', 'recordatorio', 'reserva_cancelada']);
    expect(CHANNELS.recordatorio.email).toBe('respaldo');
    for (const k of ['coach_cambiada', 'lugar_liberado', 'lugar_para_todas', 'lugar_cambiado', 'espera_movida', 'pausa_aceptada', 'pausa_no_aceptada', 'paquete_vence', 'pocas_clases'] as const) {
      expect(CHANNELS[k]).toMatchObject({ email: 'no', app: true });
    }
  });

  it('la tabla trae todos los tipos de aviso', () => {
    expect(Object.keys(CHANNELS).sort()).toEqual(
      ['clase_cancelada', 'clase_movida', 'coach_cambiada', 'espera_anotada', 'espera_movida', 'lugar_cambiado', 'lugar_liberado', 'lugar_para_todas', 'meta', 'paquete_vence', 'pausa_aceptada', 'pausa_no_aceptada', 'pocas_clases', 'recordatorio', 'reserva_cambiada', 'reserva_cancelada', 'regla_cambia', 'reserva_hecha', 'textos_cambiaron', 'tiempo_acabado', 'compra_lista', 'compra_sin_lugar', 'compra_sin_entregar'].sort(),
    );
  });

  it('el canal apagado apaga todos sus avisos, también «El estudio canceló tu clase»', () => {
    expect(channelsFor('clase_cancelada', { ...todo, email: false })).toMatchObject({ email: 'apagado', push: 'enviar' });
    expect(channelsFor('clase_cancelada', { ...todo, app: false })).toMatchObject({ email: 'enviar', push: 'apagado' });
    // Con «En la app» apagado, el de respaldo sigue en pie: sale por correo (lo decide deliverOne, tarea 9).
    expect(channelsFor('recordatorio', { ...todo, app: false })).toEqual({ email: 'enviar', push: 'apagado', backup: true });
    expect(channelsFor('recordatorio', { ...todo, email: false })).toEqual({ email: 'apagado', push: 'enviar', backup: true });
  });

  it('cada tipo apaga los suyos en los dos canales', () => {
    expect(channelsFor('recordatorio', { ...todo, recordatorio: false })).toMatchObject({ email: 'apagado', push: 'apagado' });
    expect(channelsFor('lugar_liberado', { ...todo, lugar: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    expect(channelsFor('lugar_para_todas', { ...todo, lugar: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    expect(channelsFor('tiempo_acabado', { ...todo, lugar: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    expect(channelsFor('paquete_vence', { ...todo, paquete: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    expect(channelsFor('pocas_clases', { ...todo, paquete: false })).toMatchObject({ email: 'no_aplica', push: 'apagado' });
    // Sin interruptor de tipo: solo los de canal.
    expect(channelsFor('clase_movida', { ...todo, recordatorio: false, lugar: false, paquete: false })).toMatchObject({ email: 'enviar', push: 'enviar' });
  });

  it('un tipo que no conoce no sale por ningún lado', () => {
    expect(channelsFor('otro', todo)).toEqual({ email: 'no_aplica', push: 'no_aplica', backup: false });
  });
});

describe('el botón del correo', () => {
  it.each([
    ['/mis-clases', 'Ver mis clases'],
    ['/mis-clases/camino', 'Ver tu camino'],
    ['/clase/1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed', 'Ver la clase'],
    ['/paquetes', 'Ver paquetes'],
    ['/', 'Abrir LÜMA'],
  ])('%s → %s', (href, label) => {
    expect(noticeButton(href)).toBe(label);
  });
});

describe('el mensaje push (lectura 10)', () => {
  const NOW = at('2026-11-23', '15:00');
  const base = { id: '5f0c8a52-6a3e-4a52-9a35-3a7d2a1c0b11', title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3', href: '/mis-clases' };

  it('el recordatorio vive hasta la clase, con urgencia normal y sin Topic', () => {
    const m = pushMessage({ ...base, kind: 'recordatorio', dedupeKey: 'recordatorio:abc' }, at('2026-11-23', '18:00'), NOW, 2);
    expect(m).toMatchObject({ ttl: 3 * 3600, urgency: 'normal', topic: undefined });
    expect(JSON.parse(m.payload)).toEqual({ title: base.title, body: base.body, href: '/mis-clases', tag: base.id, unread: 2 });
  });

  it('la oferta: urgencia alta, y «Se acabó el tiempo» con el mismo Topic y la misma etiqueta', () => {
    const entry = '0b3f5c0e-2a1d-4c7b-8e9f-1a2b3c4d5e6f';
    const libre = pushMessage({ ...base, kind: 'lugar_liberado', href: '/clase/x', dedupeKey: `liberado:${entry}` }, at('2026-11-23', '15:30'), NOW, 1);
    const fin = pushMessage({ ...base, kind: 'tiempo_acabado', href: '/clase/x', dedupeKey: `tiempo:${entry}` }, at('2026-11-23', '18:00'), NOW, 1);
    expect(libre).toMatchObject({ urgency: 'high', ttl: 1800, topic: '0b3f5c0e2a1d4c7b8e9f1a2b3c4d5e6f' });
    expect(fin).toMatchObject({ urgency: 'normal', topic: libre.topic });
    expect(JSON.parse(fin.payload).tag).toBe(JSON.parse(libre.payload).tag);
    expect(libre.topic).toMatch(/^[A-Za-z0-9_-]{1,32}$/);
  });

  it('«Se liberó un lugar» (para todas) va con urgencia alta y sin Topic: cada uno es otro lugar', () => {
    const n = { id: 'n1', kind: 'lugar_para_todas', title: 'Se liberó un lugar', body: 'x', href: '/clase/x', dedupeKey: 'todas:fila:1' };
    expect(pushMessage(n, at('2026-11-23', '15:30'), at('2026-11-23', '15:00'), 1)).toMatchObject({ urgency: 'high', topic: undefined });
  });

  it('el TTL va de 1 minuto a 1 día', () => {
    expect(pushMessage({ ...base, kind: 'pausa_aceptada', dedupeKey: 'pausa:x' }, new Date(NOW.getTime() + 5_000), NOW, 0).ttl).toBe(60);
    expect(pushMessage({ ...base, kind: 'pausa_aceptada', dedupeKey: 'pausa:x' }, new Date(NOW.getTime() + 9 * 86_400_000), NOW, 0).ttl).toBe(86_400);
  });

  it('«El estudio canceló tu clase» con el mensaje más largo del equipo sale entero, sin corte nuestro', () => {
    const aviso = notices.claseCancelada('b1', { when: 'Mié 25 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' }, '🌧'.repeat(MAX_MENSAJE));
    const m = pushMessage({ ...aviso, id: base.id }, at('2026-11-23', '18:00'), NOW, 1);
    expect(JSON.parse(m.payload).body).toBe(aviso.body);
    expect(aviso.body.endsWith('🌧'.repeat(MAX_MENSAJE))).toBe(true);
    expect(Buffer.byteLength(m.payload)).toBeLessThan(2048);
  });

  it('cabe de sobra en los 4 KB', () => {
    const m = pushMessage({ ...base, kind: 'recordatorio', title: 'T'.repeat(200), body: 'B'.repeat(500), dedupeKey: 'recordatorio:abc' }, at('2026-11-23', '18:00'), NOW, 99);
    expect(Buffer.byteLength(m.payload)).toBeLessThan(2048);
  });
});
