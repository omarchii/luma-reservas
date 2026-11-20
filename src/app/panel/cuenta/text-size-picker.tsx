'use client';

import { useId, useState, useTransition } from 'react';
import { FieldMessage } from '@/components/kit/field-message';
import { TEXT_SIZES, TEXT_SIZE_LABELS, type TextSize } from '@/lib/accounts/text-size';
import { applyTextSize } from '@/lib/accounts/text-size-cookie';
import { NETWORK_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { setTextSizeAction } from './text-size-action';

/**
 * Tamaño de letra (diseño 12, "Cómo se ve el panel"): tres botones juntos. La letra cambia al tocar,
 * sin esperar; si no se pudo guardar (por ejemplo en "Ver como"), regresa a la de antes y dice por qué.
 */
export function TextSizePicker({ initial }: { initial: TextSize }) {
  const labelId = useId();
  const msgId = useId();
  const [value, setValue] = useState<TextSize>(initial);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function choose(next: TextSize) {
    if (next === value) return;
    const prev = value;
    setValue(next);
    setError(null);
    applyTextSize(next);
    startTransition(async () => {
      let message: string | null = null;
      try {
        const r = await setTextSizeAction(next);
        if (!r.ok) message = r.message;
      } catch {
        message = NETWORK_ERROR;
      }
      if (message) {
        setValue(prev);
        applyTextSize(prev);
        setError(message);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="font-medium">
        Tamaño de la letra
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={error ? msgId : undefined}
        className="inline-flex max-w-full gap-0.5 self-start rounded-full bg-tint p-1"
      >
        {TEXT_SIZES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={value === s}
            onClick={() => choose(s)}
            className={cn(
              'min-h-11 rounded-full px-4 font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-[var(--t-fast)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--em)] motion-reduce:transition-none',
              value === s ? 'bg-surface text-ink shadow-[0_1px_3px_rgba(0,0,0,.14)]' : 'text-muted-foreground hover:text-ink',
            )}
          >
            {TEXT_SIZE_LABELS[s]}
          </button>
        ))}
      </div>
      <FieldMessage id={msgId}>{error}</FieldMessage>
      <p className="text-base text-muted-foreground">Se queda así cada vez que entres, desde cualquier teléfono o computadora.</p>
    </div>
  );
}
