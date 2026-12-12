'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import { useRef, useState, type ReactNode } from 'react';
import { Spinner } from '@/components/publish/spinner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { VENTANA } from './sheet';
import { useSheetDrag } from './use-sheet-drag';

export type ConfirmDialogProps = {
  open: boolean;
  title: ReactNode;
  /** Qué pasa si confirma (las consecuencias). */
  body: ReactNode;
  confirmLabel: string;
  /** Lo que dice el botón de no hacer nada (por omisión, «Cancelar»). */
  cancelLabel?: string;
  /** 'danger' (por omisión) pinta la acción como peligrosa; 'default', como la acción normal. */
  tone?: 'danger' | 'default';
  onConfirm: () => void;
  onCancel: () => void;
  /** Mientras se hace: el botón de la acción espera y no se puede volver a tocar. */
  confirming?: boolean;
  /** A dónde va el foco al cerrar. Por omisión, a lo que abrió el diálogo (si ya no existe, conviene decir a dónde). */
  finalFocus?: AlertDialog.Popup.Props['finalFocus'];
};

/**
 * La pregunta antes de lo que no tiene Deshacer inmediato (por ejemplo, desactivar una cuenta, o «¿Salir sin guardar?»).
 * Hasta 599 px, una hoja que sube, de 85 % como máximo, que se baja arrastrando su manija (eso es «Cancelar»); desde
 * 600, la misma ventana de 460 al centro que la `Sheet`, con su entrada en tableta (D-66; libre-d.css:608-614,
 * hojas.css:76-79). Sin ✕: trae «Cancelar». Va en su propia capa, encima de las hojas.
 * Mientras confirma, los botones se quedan enfocables: el lector anuncia que está esperando, y no se puede bajar.
 */
export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel = 'Cancelar', tone = 'danger', onConfirm, onCancel, confirming = false, finalFocus }: ConfirmDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null);
  const drag = useSheetDrag({ enabled: !confirming, onDismiss: onCancel });
  // Como en la `Sheet`: si se abre o se cierra por otro lado, o se soltó abajo y quien la usa no la cerró, el arrastre ya no cuenta.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) drag.clear();
  } else if (open && drag.dismissed) {
    drag.clear();
  }
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => { if (!next && !confirming) onCancel(); }} onOpenChangeComplete={(o) => { if (!o) drag.reset(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-[60] bg-scrim transition-opacity duration-[250ms] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <AlertDialog.Popup
          initialFocus={cancel}
          finalFocus={finalFocus}
          data-dragging={drag.dragging ? '' : undefined}
          style={drag.style}
          className={cn(
            'fixed inset-x-0 bottom-0 z-[61] flex max-h-[85dvh] flex-col gap-3.5 overflow-y-auto overscroll-contain rounded-t-[1.5rem] bg-background px-6 pt-3 pb-[calc(1.75rem+env(safe-area-inset-bottom))] text-ink shadow-[0_-10px_40px_rgba(44,44,44,.12)] outline-none',
            'transition-[translate,opacity] duration-500 ease-ui data-starting-style:translate-y-12 data-starting-style:opacity-0 data-ending-style:translate-y-12 data-ending-style:opacity-0 data-dragging:transition-none motion-reduce:transition-none',
            VENTANA,
            'ventana:px-8 ventana:pt-8 ventana:pb-7',
          )}
        >
          {/* La manija (solo celular): 28 de alto con la raya al centro, en el mismo lugar que antes (12 arriba; 14 entre piezas, hojas.css:74). */}
          <div aria-hidden className="-mt-3 -mb-3 flex h-7 shrink-0 cursor-grab touch-none items-center justify-center ventana:hidden" {...drag.handle}>
            <span className="h-1 w-10 rounded-full bg-(--line-2) opacity-50" />
          </div>
          <AlertDialog.Title className="text-center font-heading text-[1.5rem] leading-[1.15]">{title}</AlertDialog.Title>
          {/* El renglón bajo el título: 15 px, interlínea 1,4 y 10 px más arriba (linea.css:1043, `.b1-sub`). */}
          <AlertDialog.Description className="-mt-2.5 text-center text-[0.9375rem] leading-[1.4] text-muted-ink">{body}</AlertDialog.Description>
          {/* Cancelar va primero en el código: abre con el foco ahí (un Enter de más no desactiva nada) y el Tab sigue
              el orden que se ve. Se ve igual que el dibujo: en el celular la acción arriba; desde 600, a la derecha. */}
          <div className="flex flex-col-reverse items-center gap-2.5 *:min-w-[14.375rem] ventana:flex-row ventana:justify-center ventana:gap-3 ventana:*:min-w-0">
            <Button ref={cancel} variant="secondary" onClick={onCancel} disabled={confirming} focusableWhenDisabled>
              {cancelLabel}
            </Button>
            <Button variant={tone === 'danger' ? 'destructive' : 'default'} onClick={onConfirm} disabled={confirming} focusableWhenDisabled aria-busy={confirming || undefined}>
              {confirming ? <Spinner className="size-5 border-current/30 border-t-current" /> : null}
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
