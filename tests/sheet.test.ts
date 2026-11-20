import { describe, expect, it } from 'vitest';
import { SHEET_DRAG_CLOSE_PX, sheetDragOffset, shouldCloseOnDrag } from '@/components/kit/sheet-drag';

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
