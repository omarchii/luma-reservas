import { describe, expect, it } from 'vitest';
import { formatMXN as dePrecios } from '@/lib/alumna/precios';
import { formatMXN } from '@/lib/formato-dinero';

describe('formatMXN, en un módulo puro (plan de Alumnas, tarea 2)', () => {
  it('pesos sin centavos y con comas, como la web', () => {
    expect([145000, 15000, 340000, 0, 9999900, 99999900, 100000000].map(formatMXN)).toEqual(['$1,450', '$150', '$3,400', '$0', '$99,999', '$999,999', '$1,000,000']);
  });
  it('un precio viejo con centavos se redondea al peso', () => {
    expect([145049, 145050, 99, 49].map(formatMXN)).toEqual(['$1,450', '$1,451', '$1', '$0']);
  });
  it('`precios.ts` vuelve a exportar la misma función (ventas, paquetes y la alumna no cambian)', () => {
    expect(dePrecios).toBe(formatMXN);
  });
});
