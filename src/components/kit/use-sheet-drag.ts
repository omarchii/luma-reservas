'use client';

import { useRef, useState } from 'react';
import { sheetDragOffset, sheetDragStyle, shouldCloseOnDrag, type SheetDrag } from './sheet-drag';

/**
 * El arrastre de la manija de una hoja en el celular, igual en el panel (kit/sheet.tsx) y en la alumna
 * (alumna/sheet.tsx). Al soltarla más abajo del límite llama a `onDismiss`; si no, regresa.
 * `enabled: false`: la manija no arrastra (una hoja que no se puede cerrar).
 */
export function useSheetDrag({ enabled = true, onDismiss }: { enabled?: boolean; onDismiss: () => void }) {
  // Dónde se tocó la manija (null si no se está arrastrando). En una ref: soltar y perder la captura llegan
  // seguidos y el segundo no debe ver un valor viejo.
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState<SheetDrag>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled || !e.isPrimary || e.button !== 0) return;
    start.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ y: 0, dragging: true, dismissed: false });
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || start.current == null) return;
    setDrag({ y: sheetDragOffset(e.clientY - start.current), dragging: true, dismissed: false });
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || start.current == null) return;
    const delta = e.clientY - start.current;
    start.current = null;
    if (e.type === 'pointerup' && shouldCloseOnDrag(delta)) {
      setDrag({ y: sheetDragOffset(delta), dragging: false, dismissed: true });
      onDismiss();
    } else {
      setDrag(null);
    }
  };

  return {
    dragging: drag?.dragging ?? false,
    /** Se soltó abajo y va de salida: si quien la usa no la cierra, hay que olvidarlo (la hoja del kit). */
    dismissed: drag?.dismissed ?? false,
    style: sheetDragStyle(drag),
    /** Olvida el arrastre (al terminar de cerrarse). */
    reset: () => {
      start.current = null;
      setDrag(null);
    },
    /** Solo el estado, sin la ref: se puede llamar mientras se dibuja (la hoja del kit, al abrirse por otro lado). */
    clear: () => setDrag(null),
    /** Van en la manija. */
    handle: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onLostPointerCapture: onPointerEnd },
  };
}
