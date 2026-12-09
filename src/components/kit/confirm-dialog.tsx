'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import { useRef, type ReactNode } from 'react';
import { Spinner } from '@/components/publish/spinner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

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
 * La pregunta antes de lo que no tiene Deshacer inmediato (por ejemplo, desactivar una cuenta): en el celular una hoja
 * que sube; en computadora un cuadro al centro (libre-d.css:608-614). Va en su propia capa, encima de las hojas.
 * Mientras confirma, los botones se quedan enfocables: el lector anuncia que está esperando.
 */
export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel = 'Cancelar', tone = 'danger', onConfirm, onCancel, confirming = false, finalFocus }: ConfirmDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => { if (!next && !confirming) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-[60] bg-scrim transition-opacity duration-[250ms] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <AlertDialog.Popup
          initialFocus={cancel}
          finalFocus={finalFocus}
          className={cn(
            'fixed inset-x-0 bottom-0 z-[61] flex flex-col gap-[1.125rem] rounded-t-[1.5rem] bg-background px-6 pt-3 pb-[calc(1.75rem+env(safe-area-inset-bottom))] text-ink shadow-[0_-10px_40px_rgba(44,44,44,.12)] outline-none',
            'transition-[translate,opacity] duration-500 ease-ui data-starting-style:translate-y-12 data-starting-style:opacity-0 data-ending-style:translate-y-12 data-ending-style:opacity-0 motion-reduce:transition-none',
            'lg:inset-auto lg:top-1/2 lg:left-1/2 lg:w-[min(28.75rem,calc(100vw-2.5rem))] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[1.5rem] lg:px-8 lg:pt-8 lg:pb-7 lg:shadow-[0_24px_60px_-20px_rgba(44,44,44,.3)]',
            'lg:transition-opacity lg:duration-[250ms] lg:motion-reduce:transition-none lg:data-starting-style:-translate-y-1/2 lg:data-ending-style:-translate-y-1/2',
          )}
        >
          <span aria-hidden className="h-1 w-10 self-center rounded-full bg-(--line-2) opacity-50 lg:hidden" />
          <AlertDialog.Title className="text-center font-heading text-[1.5rem] leading-[1.15]">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-center text-base text-muted-ink">{body}</AlertDialog.Description>
          {/* Cancelar va primero en el código: abre con el foco ahí (un Enter de más no desactiva nada) y el Tab sigue
              el orden que se ve. Se ve igual que el dibujo: en el celular la acción arriba; en computadora, a la derecha. */}
          <div className="flex flex-col-reverse items-center gap-2.5 *:min-w-[14.375rem] lg:flex-row lg:justify-center lg:gap-3 lg:*:min-w-0">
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
