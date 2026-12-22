import { describe, expect, it } from 'vitest';
import type { PaymentMethod } from '@/db/schema';
import { formasDeCaja, formasPorOrigen, partesPorOrigen, porQueNoElDinero, type DineroLeido, type PagoLeido } from '@/lib/caja/dinero-venta';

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
  it('las partes del regreso: una por forma y venta de origen, y suman lo mismo que por forma', () => {
    const p = (id: string, method: PaymentMethod, amountCents: number, origen?: [string, PaymentMethod]) =>
      ({ id, method, amountCents, status: 'pagado', correctionId: null, registeredBy: null, createdAt: new Date(0), fromPaymentId: origen ? `de-${id}` : null, originPaymentId: origen?.[0] ?? null, origenMethod: origen?.[1] ?? null });
    const d = { venta: {}, reembolsos: [], pagos: [p('1', 'efectivo', 130000), p('2', 'traspaso', 150000, ['b', 'terminal']), p('3', 'traspaso', 60000, ['a', 'efectivo']), { ...p('4', 'terminal', 999), status: 'anulado' }] } as unknown as DineroLeido;
    const origenes = new Map([['a', { saleId: 'v1', folio: 'L-0001', cuando: new Date(1) }], ['b', { saleId: 'v2', folio: 'L-0002', cuando: new Date(2) }]]);
    // Dos partes en efectivo, de ventas distintas: no se juntan aquí; en `formasPorOrigen`, sí.
    expect(partesPorOrigen(d, origenes)).toEqual([{ method: 'efectivo', amountCents: 60000, de: 'L-0001' }, { method: 'terminal', amountCents: 150000, de: 'L-0002' }, { method: 'efectivo', amountCents: 130000, de: null }]);
    expect(formasPorOrigen(d)).toEqual([{ method: 'efectivo', amountCents: 190000 }, { method: 'terminal', amountCents: 150000 }]);
    expect(() => partesPorOrigen(d, new Map())).toThrow('no tiene venta de origen');
  });
});
