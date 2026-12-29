import { describe, expect, it } from 'vitest';
import { avisosDe, cuandoAviso, hayNuevos, tipoDeAviso } from '@/lib/panel/avisos-fila';
import type { NotificationView } from '@/lib/notifications/service';

const ahora = new Date('2026-12-09T17:00:00Z'); // miércoles 9, 12:00 en Cancún (UTC−5)
const aviso = (id: string, creado: string, leido: boolean, actor: NotificationView['actor'] = null): NotificationView => ({
  id,
  message: `Aviso ${id}`,
  href: '/panel',
  readAt: leido ? new Date(creado) : null,
  createdAt: new Date(creado),
  actor,
});

describe('cuandoAviso', () => {
  const c = (creado: string, ya = ahora) => cuandoAviso(new Date(creado), ya);

  it('del día: «Hace N min» y «Hace N h», nunca menos de un minuto', () => {
    expect(c('2026-12-09T16:40:00Z')).toBe('Hace 20 min');
    expect(c('2026-12-09T16:59:40Z')).toBe('Hace 1 min');
    expect(c('2026-12-09T17:00:30Z')).toBe('Hace 1 min'); // reloj del servidor un poco adelantado
    expect(c('2026-12-09T16:00:00Z')).toBe('Hace 1 h');
    expect(c('2026-12-09T14:05:00Z')).toBe('Hace 2 h');
    expect(c('2026-12-09T05:10:00Z')).toBe('Hace 11 h'); // 00:10 en Cancún: sigue siendo hoy
  });

  it('«Ayer» por el día de Cancún, no por 24 h', () => {
    expect(c('2026-12-09T04:50:00Z')).toBe('Ayer'); // 23:50 del martes en Cancún (ya miércoles en UTC)
    expect(c('2026-12-09T04:50:00Z', new Date('2026-12-09T05:10:00Z'))).toBe('Ayer'); // hace 20 min, pero antes de medianoche
    expect(c('2026-12-08T06:00:00Z')).toBe('Ayer'); // hace 35 h, el martes a la 1:00
  });

  it('más viejos: la fecha corta; de otro año, con el año', () => {
    expect(c('2026-12-08T04:30:00Z')).toBe('Lun 7 dic'); // 23:30 del lunes en Cancún
    expect(c('2026-12-02T15:00:00Z')).toBe('Mié 2 dic');
    expect(c('2025-12-07T15:00:00Z')).toBe('Dom 7 dic 2025');
  });
});

describe('tipoDeAviso', () => {
  it('sale de la pantalla a la que lleva', () => {
    expect(tipoDeAviso('/panel/equipo/solicitudes/7')).toBe('persona');
    expect(tipoDeAviso('/panel/mi-perfil')).toBe('persona');
    expect(tipoDeAviso('/panel/clases?dia=2026-12-09')).toBe('clase');
    expect(tipoDeAviso('/panel/pausas')).toBe('pausa');
    expect(tipoDeAviso('/panel/publicar')).toBe('pagina');
    expect(tipoDeAviso('/panel/avisos')).toBe('otro');
    expect(tipoDeAviso('/panel')).toBe('otro');
  });
  it('el del correo que Conekta no acepta, que lleva a la ficha de la alumna, trae el sobre; otro a esa ficha, no', () => {
    expect(tipoDeAviso('/panel/alumnas?alumna=a1', 'correo-pago:a1')).toBe('correo');
    expect(tipoDeAviso('/panel/alumnas?alumna=a1', 'otra:a1')).toBe('persona');
    expect(tipoDeAviso('/panel/alumnas?alumna=a1', null)).toBe('persona');
  });
});

describe('avisosDe', () => {
  const avisos = avisosDe(
    [aviso('a', '2026-12-09T16:40:00Z', false, { name: 'Gaby', photoKey: 'f/gaby.webp' }), aviso('b', '2026-12-09T14:05:00Z', true), aviso('c', '2026-12-08T23:05:00Z', false)],
    ahora,
    (k) => `https://fotos.test/${k}`,
  );

  it('una sola lista, en el orden que llega, cada uno con su tiempo', () => {
    expect(avisos.map((a) => a.cuando)).toEqual(['Hace 20 min', 'Hace 2 h', 'Ayer']);
  });

  it('cada aviso dice si está sin leer y trae la foto de quien lo originó', () => {
    expect(avisos[0]).toEqual({ id: 'a', mensaje: 'Aviso a', cuando: 'Hace 20 min', sinLeer: true, tipo: 'otro', quien: { nombre: 'Gaby', foto: 'https://fotos.test/f/gaby.webp' } });
    expect(avisos[1]).toMatchObject({ sinLeer: false, quien: null });
  });

  it('sabe si queda alguno sin leer', () => {
    expect(hayNuevos(avisos)).toBe(true);
    expect(hayNuevos(avisosDe([aviso('b', '2026-12-09T14:05:00Z', true)], ahora, (k) => k))).toBe(false);
    expect(hayNuevos([])).toBe(false);
  });
});
