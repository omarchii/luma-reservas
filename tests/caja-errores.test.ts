import { describe, expect, it } from 'vitest';
import { CajaError, seRecarga, TEXTO_CAJA, type CodigoCaja } from '@/lib/caja/errores';

describe('los errores de Caja', () => {
  it('cada código trae su texto, y solo se recarga con los que dicen que la venta ya no está como la vio', () => {
    const codigos = Object.keys(TEXTO_CAJA) as CodigoCaja[];
    expect(codigos).toHaveLength(15);
    for (const c of codigos) expect(new CajaError(c).message).toBe(TEXTO_CAJA[c]);
    expect(codigos.filter(seRecarga).sort()).toEqual(['CAMBIO', 'CON_AJUSTES', 'EN_PAUSA', 'SOLO_REGRESANDO', 'VENCIDO', 'VENTA_EN_LINEA', 'YA_ANULADA', 'YA_DEVUELTA']);
  });
});
