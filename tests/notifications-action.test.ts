import { describe, expect, it } from 'vitest';
import { notificationAction } from '@/lib/notifications/action-label';

describe('botón de cada aviso', () => {
  it('una solicitud por revisar lleva "Revisar"', () => {
    expect(notificationAction('/panel/equipo/solicitudes/abc')).toBe('Revisar');
  });
  it('lo demás no lleva botón', () => {
    expect(notificationAction('/panel/mi-perfil')).toBeNull();
    expect(notificationAction('/panel')).toBeNull();
  });
});
