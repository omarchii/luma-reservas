import { randomUUID } from 'node:crypto';
import type { AvisoNormalizado, EstadoCobro } from '@/lib/pagos/tipos';

/** Un aviso normalizado para las pruebas (E2): lo que no se da va vacío, en pesos y moviendo dinero. */
export function avisoDe(p: Partial<AvisoNormalizado> & Pick<AvisoNormalizado, 'tipo'>): AvisoNormalizado {
  return {
    eventoId: `ev-${randomUUID()}`, referencia: null, pagoId: null, reembolsoId: null, montoCents: null, moneda: 'MXN',
    detalle: null, cobradoEn: null, codigoFallo: null, mueveDinero: true, ...p,
  };
}

/** Lo que responde `consultarCobro` en las pruebas (E2). */
export function cobroEs(p: Partial<EstadoCobro> & Pick<EstadoCobro, 'estado'>): EstadoCobro {
  return { referencia: null, montoCents: null, moneda: 'MXN', detalle: null, cobradoEn: null, codigoFallo: null, ...p };
}
