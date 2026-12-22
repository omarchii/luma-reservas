import { describe, expect, it } from 'vitest';
import { cuandoLlego, cuantosNuevos, iconoDe, quedaParaTomarlo } from '@/lib/avisos/bandeja-vista';

// Cancún no cambia de horario: UTC−5.
const NOW = new Date('2026-11-30T12:12:00Z'); // lunes 30 nov, 7:12 AM en Cancún

describe('cuándo llegó', () => {
  it('ahora, minutos, horas, ayer, la semana y lo de antes', () => {
    expect(cuandoLlego(new Date('2026-11-30T12:11:40Z'), NOW)).toBe('Ahora');
    expect(cuandoLlego(new Date('2026-11-30T12:09:00Z'), NOW)).toBe('Hace 3 min');
    expect(cuandoLlego(new Date('2026-11-30T06:30:00Z'), NOW)).toBe('Hace 5 h'); // 1:30 AM del mismo día
    expect(cuandoLlego(new Date('2026-11-30T04:00:00Z'), NOW)).toBe('Ayer'); // domingo 29, 11:00 PM
    expect(cuandoLlego(new Date('2026-11-28T15:00:00Z'), NOW)).toBe('Sáb 28');
    expect(cuandoLlego(new Date('2026-11-24T15:00:00Z'), NOW)).toBe('Mar 24'); // 6 días
    expect(cuandoLlego(new Date('2026-11-23T15:00:00Z'), NOW)).toBe('23 nov'); // 7 días o más
    expect(cuandoLlego(new Date('2026-10-03T15:00:00Z'), NOW)).toBe('3 oct');
  });
});

describe('el ícono de cada aviso', () => {
  it('uno por tipo; lo desconocido, la campana', () => {
    expect(iconoDe('recordatorio')).toBe('reloj');
    expect(iconoDe('lugar_liberado')).toBe('boleto');
    expect(iconoDe('lugar_para_todas')).toBe('boleto');
    expect(iconoDe('lugar_cambiado')).toBe('boleto');
    expect(iconoDe('tiempo_acabado')).toBe('reloj');
    expect(iconoDe('clase_cancelada')).toBe('cal');
    expect(iconoDe('reserva_hecha')).toBe('check');
    expect(iconoDe('reserva_cambiada')).toBe('check');
    expect(iconoDe('pausa_aceptada')).toBe('copo');
    expect(iconoDe('pausa_no_aceptada')).toBe('copo');
    expect(iconoDe('paquete_vence')).toBe('capas');
    expect(iconoDe('pocas_clases')).toBe('capas');
    expect(iconoDe('meta')).toBe('estrella');
    // «Actualizamos el permiso de tus datos de salud»: la campana, hasta que tenga dibujo propio.
    expect(iconoDe('textos_cambiaron')).toBe('campana');
    expect(iconoDe('otro')).toBe('campana');
  });

  it('los de la compra (P5 del dibujo, T7b): «Tu pago quedó» con la tarjeta; los dos «Tu pago sí pasó», con la información', () => {
    expect(iconoDe('compra_lista')).toBe('tarjeta');
    expect(iconoDe('compra_sin_lugar')).toBe('info');
    expect(iconoDe('compra_sin_entregar')).toBe('info');
  });
});

describe('cuánto le queda a la oferta', () => {
  it('el reloj solo («26:41») y, para el lector de pantalla, la frase entera; sin oferta o ya vencida, nada (D-63)', () => {
    expect(quedaParaTomarlo(new Date('2026-11-30T12:38:41Z'), NOW)).toEqual({ reloj: '26:41', voz: 'Te quedan 27 minutos para tomarlo' });
    expect(quedaParaTomarlo(new Date('2026-11-30T12:12:30Z'), NOW)).toEqual({ reloj: '0:30', voz: 'Te quedan 30 segundos para tomarlo' });
    // Con 100 minutos o más, en horas, como el reloj de la ventana (G25).
    expect(quedaParaTomarlo(new Date('2026-11-30T15:19:00Z'), NOW)).toEqual({ reloj: '3 h 7 min', voz: 'Te quedan 3 horas 7 minutos para tomarlo' });
    expect(quedaParaTomarlo(new Date('2026-11-30T12:12:00Z'), NOW)).toBeNull();
    expect(quedaParaTomarlo(null, NOW)).toBeNull();
  });
});

describe('cuántos nuevos', () => {
  it('en singular y en plural', () => {
    expect(cuantosNuevos(1)).toBe('1 nuevo');
    expect(cuantosNuevos(2)).toBe('2 nuevos');
  });
});
