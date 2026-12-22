import { describe, expect, it } from 'vitest';
import { ventasQueCuentan, type MovimientoDeCaja, type VentaParaContar } from '@/lib/caja/movimientos';
import { at } from './helpers/booking';

const DIA = '2026-11-23';
const v = (id: string, x: Partial<VentaParaContar> = {}): VentaParaContar => ({ id, status: 'pagada', voidKind: null, voidedAt: null, replacedBy: null, ...x });
const cobro = (saleId: string, seCancela = false) => ({ kind: 'cobro', saleId, seCancela }) as MovimientoDeCaja;
const anulada = { status: 'anulada', voidKind: 'anulada', voidedAt: at(DIA, '12:00') } as const;
const rehecha = (replacedBy: string, dia = DIA) => ({ status: 'anulada', voidKind: 'rehecha', voidedAt: at(dia, '12:00'), replacedBy }) as const;

describe('en cuántas ventas entró el dinero del día (D2)', () => {
  it('una venta con dos formas cuenta una vez; una cortesía o una sin cobro del día, ninguna', () => {
    expect(ventasQueCuentan(DIA, [cobro('a'), cobro('a')], [v('a'), v('cortesia')])).toBe(1);
  });
  it('corregida el mismo día sigue siendo una; anulada el mismo día, ninguna, también si se regresó el dinero', () => {
    expect(ventasQueCuentan(DIA, [cobro('a', true), cobro('a')], [v('a')])).toBe(1);
    expect(ventasQueCuentan(DIA, [cobro('a', true)], [v('a', anulada)])).toBe(0);
    expect(ventasQueCuentan(DIA, [cobro('a')], [v('a', anulada)])).toBe(0);
  });
  it('anulada o cambiada otro día sigue contando en el suyo', () => {
    expect(ventasQueCuentan(DIA, [cobro('a')], [v('a', { ...anulada, voidedAt: at('2026-11-24', '09:00') })])).toBe(1);
    expect(ventasQueCuentan(DIA, [cobro('a')], [v('a', rehecha('b', '2026-11-24'))])).toBe(1);
  });
  it('a medianoche: anulada a las 11:59 PM no cuenta en su día; a las 12:00 AM ya es otro día y sí cuenta', () => {
    expect(ventasQueCuentan(DIA, [cobro('a')], [v('a', { ...anulada, voidedAt: at(DIA, '23:59') })])).toBe(0);
    expect(ventasQueCuentan(DIA, [cobro('a')], [v('a', { ...anulada, voidedAt: at('2026-11-24', '00:00') })])).toBe(1);
  });
  it('cambiada el mismo día cuenta solo la nueva, con o sin diferencia, y también en dos cambios seguidos', () => {
    expect(ventasQueCuentan(DIA, [cobro('a'), cobro('b')], [v('a', rehecha('b')), v('b')])).toBe(1);
    expect(ventasQueCuentan(DIA, [cobro('a')], [v('a', rehecha('b')), v('b')])).toBe(1);
    expect(ventasQueCuentan(DIA, [cobro('a'), cobro('c')], [v('a', rehecha('b')), v('b', rehecha('c')), v('c')])).toBe(1);
  });
});
