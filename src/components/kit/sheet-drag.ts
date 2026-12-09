/** Cuánto hay que bajar la hoja (en px) desde la manija para que se cierre al soltarla en el celular. */
export const SHEET_DRAG_CLOSE_PX = 120;

/** La hoja solo baja: arrastrarla hacia arriba no la mueve. */
export const sheetDragOffset = (deltaY: number) => Math.max(0, deltaY);

/** Al soltar la manija, se cierra si bajó más de 120 px. */
export const shouldCloseOnDrag = (deltaY: number) => deltaY > SHEET_DRAG_CLOSE_PX;

/** Cuánto bajó la hoja y si se soltó para cerrarse (null: no se está arrastrando). */
export type SheetDrag = { y: number; dragging: boolean; dismissed: boolean } | null;

/** Mientras se arrastra, la hoja sigue al dedo; al soltarla abajo, termina de bajar desde donde quedó. */
export function sheetDragStyle(drag: SheetDrag): { translate: string } | undefined {
  if (drag?.dismissed) return { translate: '0 105%' };
  return drag?.y ? { translate: `0 ${drag.y}px` } : undefined;
}
