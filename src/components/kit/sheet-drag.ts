/** Cuánto hay que bajar la hoja (en px) desde la manija para que se cierre al soltarla en el celular. */
export const SHEET_DRAG_CLOSE_PX = 120;

/** La hoja solo baja: arrastrarla hacia arriba no la mueve. */
export const sheetDragOffset = (deltaY: number) => Math.max(0, deltaY);

/** Al soltar la manija, se cierra si bajó más de 120 px. */
export const shouldCloseOnDrag = (deltaY: number) => deltaY > SHEET_DRAG_CLOSE_PX;
