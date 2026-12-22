import { describe, expect, it } from 'vitest';
import { formasDeCaja, formasPorOrigen, porQueNoElDinero, type DineroLeido, type PagoLeido } from '@/lib/caja/dinero-venta';

const pago = (p: Partial<PagoLeido>): PagoLeido => ({
  id: 'p', method: 'efectivo', amountCents: 1000, status: 'pagado', correctionId: null, registeredBy: null,
  createdAt: new Date(0), fromPaymentId: null, originPaymentId: null, origenMethod: null, ...p,
});
const venta = (v: Partial<DineroLeido['venta']> = {}): DineroLeido['venta'] =>
  ({ id: 'v', channel: 'caja', status: 'pagada', ...v }) as DineroLeido['venta'];

describe('lo que se puede hacer con el dinero de una venta (D6, D8)', () => {
  it('suma por forma los pagos de caja en pie, en el orden de siempre; un traspaso no es forma de caja', () => {
    const d: DineroLeido = { venta: venta(), reembolsos: [], pagos: [
      pago({ method: 'terminal', amountCents: 700 }), pago({ method: 'efectivo', amountCents: 300 }), pago({ method: 'terminal', amountCents: 100 }),
      pago({ method: 'efectivo', amountCents: 999, status: 'anulado' }), pago({ method: 'traspaso', amountCents: 500, fromPaymentId: 'x', origenMethod: 'transferencia' }),
    ] };
    expect(formasDeCaja(d)).toEqual([{ method: 'efectivo', amountCents: 300 }, { method: 'terminal', amountCents: 800 }]);
    expect(formasPorOrigen(d)).toEqual([{ method: 'efectivo', amountCents: 300 }, { method: 'terminal', amountCents: 800 }, { method: 'transferencia', amountCents: 500 }]);
  });
  it('una venta en línea, por link, con un pago de la pasarela o con un traspaso que viene de uno, no se toca', () => {
    for (const d of [
      { venta: venta({ channel: 'en_linea' }), pagos: [], reembolsos: [] },
      { venta: venta({ channel: 'link' }), pagos: [], reembolsos: [] },
      { venta: venta(), pagos: [pago({ method: 'spei' })], reembolsos: [] },
      { venta: venta(), pagos: [pago({ method: 'traspaso', fromPaymentId: 'x', origenMethod: 'en_linea' })], reembolsos: [] },
    ] as DineroLeido[]) expect(porQueNoElDinero(d)).toBe('VENTA_EN_LINEA');
  });
  it('con un reembolso que no quedó fallido, YA_DEVUELTA; uno fallido no cuenta; anulada, YA_ANULADA', () => {
    const r = (status: string) => ({ status }) as DineroLeido['reembolsos'][number];
    expect(porQueNoElDinero({ venta: venta(), pagos: [], reembolsos: [r('pendiente')] })).toBe('YA_DEVUELTA');
    expect(porQueNoElDinero({ venta: venta(), pagos: [], reembolsos: [r('fallido')] })).toBeNull();
    expect(porQueNoElDinero({ venta: venta({ status: 'anulada' }), pagos: [], reembolsos: [] })).toBe('YA_ANULADA');
  });
});
