'use client';

import { Send } from 'lucide-react';
import { useState } from 'react';
import { Sheet } from '@/components/kit/sheet';
import { LimitedField } from '@/components/limited-field';
import { Button } from '@/components/ui/button';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { ADJUST_REASONS } from '@/lib/team/adjust-reasons';
import { cn } from '@/lib/utils';

// El mensaje no sale en la página (lo ve la coach en su perfil): por eso no dice "en tu página".
const REASON_OVER = 'Acórtalo para que quepa.';

/**
 * "Pedirle un ajuste": motivos de un toque que escriben el mensaje y el mensaje para la coach (obligatorio).
 * El texto lo guarda la pantalla: si se cierra la hoja, sigue ahí al volver a abrirla.
 * Un motivo reemplaza el texto si está vacío o sigue siendo el del motivo anterior; si es texto propio, se
 * agrega abajo. "Otra cosa" no borra: solo lleva al campo.
 */
export function AdjustSheet({
  open,
  onOpenChange,
  name,
  reason,
  onReason,
  error,
  busy,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  reason: string;
  onReason: (v: string) => void;
  error?: string;
  busy: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const focusField = () => document.getElementById('reject-reason')?.focus();

  function pick(i: number) {
    const message = ADJUST_REASONS[i].message;
    const previous = picked !== null ? ADJUST_REASONS[picked].message : null;
    if (message && (!reason.trim() || reason === previous)) onReason(message);
    // Sobre un texto propio, el motivo se agrega en un renglón nuevo (no borra lo escrito).
    else if (message && !reason.includes(message)) onReason(`${reason.trimEnd()}
${message}`);
    setPicked(i);
    focusField();
  }

  function type(v: string) {
    onReason(v);
    // Si el texto ya no trae el mensaje del motivo elegido, el motivo deja de estar marcado.
    if (picked !== null && !v.includes(ADJUST_REASONS[picked].message)) setPicked(null);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Solicitud"
      title={`Pedirle un ajuste a ${name}`}
      description={`Su perfil en la página se queda como está. ${name} recibe tu mensaje y puede volver a mandarlo.`}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" form="adjust-form" loading={busy}>
            <Send aria-hidden />
            {busy ? 'Mandando…' : `Mandar a ${name}`}
          </Button>
        </>
      }
    >
      <form id="adjust-form" noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2.5">
          <p id="adjust-reasons" className="font-medium">
            ¿Qué hay que cambiar?
          </p>
          <div role="group" aria-labelledby="adjust-reasons" className="flex flex-wrap gap-2">
            {ADJUST_REASONS.map((r, i) => (
              <button
                key={r.label}
                type="button"
                aria-pressed={picked === i}
                onClick={() => pick(i)}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border px-4 font-medium outline-none focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 motion-safe:transition-[background-color,border-color,color,transform] motion-safe:duration-(--t-fast) motion-safe:active:scale-[.96]',
                  picked === i ? 'border-primary bg-primary text-primary-foreground' : 'border-[var(--field)] bg-surface text-ink hover:border-ink',
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <LimitedField
          id="reject-reason"
          label={`Mensaje para ${name}`}
          multiline
          required
          max={TEXT_LIMITS.rejectReason}
          value={reason}
          onChange={type}
          busy={busy}
          error={error}
          overMessage={REASON_OVER}
          hint={`${name} lo verá en su perfil. Dile qué cambiar para que sepa qué hacer.`}
        />
      </form>
    </Sheet>
  );
}
