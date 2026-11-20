'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

export type ConfirmDialogProps = {
  open: boolean;
  title: ReactNode;
  /** Qué pasa si confirma (las consecuencias). */
  body: ReactNode;
  confirmLabel: string;
  tone?: 'danger';
  onConfirm: () => void;
  onCancel: () => void;
  /** Mientras se hace: el botón de la acción espera y no se puede volver a tocar. */
  confirming?: boolean;
};

/**
 * Confirmación al centro, solo para lo que no tiene Deshacer inmediato (por ejemplo, desactivar una cuenta).
 * "Cancelar" recibe el foco al abrir, para que un Enter de más no haga la acción.
 */
export function ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onCancel, confirming = false }: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => { if (!next && !confirming) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-[rgba(44,44,44,.28)] transition-opacity duration-(--t-base) data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <AlertDialog.Popup
          className="fixed top-1/2 left-1/2 z-50 w-[min(440px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-background px-6 pt-6.5 pb-5 text-ink shadow-lift outline-none transition-[translate,scale,opacity] duration-(--t-sheet) ease-spring data-starting-style:translate-y-[-46%] data-starting-style:scale-[.94] data-starting-style:opacity-0 data-ending-style:translate-y-[-46%] data-ending-style:scale-[.94] data-ending-style:opacity-0 motion-reduce:transition-none"
        >
          <AlertDialog.Title className="mb-2.5 font-heading text-[26px] leading-tight">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-base text-muted-foreground">{body}</AlertDialog.Description>
          <div className="mt-5.5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <AlertDialog.Close render={<Button variant="secondary" />} disabled={confirming}>
              Cancelar
            </AlertDialog.Close>
            <Button variant="destructive" onClick={onConfirm} disabled={confirming} aria-busy={confirming || undefined}>
              {confirming ? <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden /> : null}
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
