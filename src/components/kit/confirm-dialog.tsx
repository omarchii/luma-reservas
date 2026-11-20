'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import type { ReactNode } from 'react';
import { Spinner } from '@/components/publish/spinner';
import { Button } from '@/components/ui/button';

export type ConfirmDialogProps = {
  open: boolean;
  title: ReactNode;
  /** Qué pasa si confirma (las consecuencias). */
  body: ReactNode;
  confirmLabel: string;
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
 * Confirmación al centro, solo para lo que no tiene Deshacer inmediato (por ejemplo, desactivar una cuenta).
 * Va en su propia capa, encima de las hojas, para que también las oscurezca.
 * Mientras confirma, los botones se quedan enfocables: el lector anuncia que está esperando.
 */
export function ConfirmDialog({ open, title, body, confirmLabel, tone = 'danger', onConfirm, onCancel, confirming = false, finalFocus }: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => { if (!next && !confirming) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-[60] bg-[rgba(24,18,12,.44)] backdrop-blur-[3px] transition-opacity duration-(--t-base) data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <AlertDialog.Popup
          finalFocus={finalFocus}
          className="fixed top-1/2 left-1/2 z-[61] w-[min(440px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-background px-6 pt-6.5 pb-5 text-ink shadow-lift outline-none transition-[translate,scale,opacity] duration-(--t-sheet) ease-spring data-starting-style:translate-y-[-46%] data-starting-style:scale-[.94] data-starting-style:opacity-0 data-ending-style:translate-y-[-46%] data-ending-style:scale-[.94] data-ending-style:opacity-0 motion-reduce:transition-none"
        >
          <AlertDialog.Title className="mb-2.5 font-heading text-[26px] leading-tight">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-base text-muted-foreground">{body}</AlertDialog.Description>
          <div className="mt-5.5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onCancel} disabled={confirming} focusableWhenDisabled>
              Cancelar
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
