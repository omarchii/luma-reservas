import { describe, expect, it } from 'vitest';
import { paqueteSchema } from '@/lib/equipo/ventas';

const base = { ventaId: '0b6f8f2e-6c1a-4f8e-9a51-3f3d2b1c0a11', typeKey: '12', pago: { cortesia: true as const } };

describe('la venta pide lo que la hoja enseñó (`vio`; plan de Ajustes, C4, duda 5)', () => {
  it('sin `vio` no pasa', () => {
    expect(paqueteSchema.safeParse(base).success).toBe(false);
  });

  it('con `vio` pasa; el Ilimitado manda clases null', () => {
    expect(paqueteSchema.safeParse({ ...base, vio: { clases: 12, vigenciaDias: 30 } }).success).toBe(true);
    expect(paqueteSchema.safeParse({ ...base, typeKey: 'ilimitado', vio: { clases: null, vigenciaDias: 30 } }).success).toBe(true);
  });

  it('un `vio` raro no pasa', () => {
    for (const vio of [{ clases: 0, vigenciaDias: 30 }, { clases: 12 }, { clases: 12, vigenciaDias: 0 }, null]) {
      expect(paqueteSchema.safeParse({ ...base, vio }).success, JSON.stringify(vio)).toBe(false);
    }
  });
});
