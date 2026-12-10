import { describe, expect, it } from 'vitest';
import { existeElMuestrario } from '@/lib/panel/muestrario';

describe('el muestrario de las piezas', () => {
  it('solo existe en las pruebas de navegador y nunca en producción', () => {
    expect(existeElMuestrario({ E2E: '1', NODE_ENV: 'development' })).toBe(true);
    expect(existeElMuestrario({ E2E: '1', NODE_ENV: 'production' })).toBe(false);
    expect(existeElMuestrario({ NODE_ENV: 'development' })).toBe(false);
    expect(existeElMuestrario({ E2E: 'true', NODE_ENV: 'test' })).toBe(false);
  });
});
