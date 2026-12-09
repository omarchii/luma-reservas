import { describe, expect, it } from 'vitest';
import { SHEET_DRAG_CLOSE_PX, sheetDragOffset, sheetDragStyle, shouldCloseOnDrag } from '@/components/kit/sheet-drag';

describe('arrastrar la hoja para cerrarla', () => {
  it('se cierra solo si bajó más de 120 px', () => {
    expect(SHEET_DRAG_CLOSE_PX).toBe(120);
    expect(shouldCloseOnDrag(0)).toBe(false);
    expect(shouldCloseOnDrag(120)).toBe(false);
    expect(shouldCloseOnDrag(121)).toBe(true);
    expect(shouldCloseOnDrag(-300)).toBe(false);
  });

  it('hacia arriba no se mueve', () => {
    expect(sheetDragOffset(-40)).toBe(0);
    expect(sheetDragOffset(80)).toBe(80);
  });
});

describe('dónde se pinta la hoja mientras se arrastra', () => {
  it('sin arrastre, en su lugar', () => {
    expect(sheetDragStyle(null)).toBeUndefined();
    expect(sheetDragStyle({ y: 0, dragging: true, dismissed: false })).toBeUndefined();
  });
  it('sigue al dedo', () => {
    expect(sheetDragStyle({ y: 48, dragging: true, dismissed: false })).toEqual({ translate: '0 48px' });
  });
  it('si se soltó abajo, termina de bajar', () => {
    expect(sheetDragStyle({ y: 200, dragging: false, dismissed: true })).toEqual({ translate: '0 105%' });
    expect(sheetDragStyle({ y: 0, dragging: false, dismissed: true })).toEqual({ translate: '0 105%' });
  });
});
