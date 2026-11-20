'use client';

import { useId, useState, useTransition } from 'react';
import { FieldMessage } from '@/components/kit/field-message';
import { Segmented } from '@/components/kit/segmented';
import { TEXT_SIZES, TEXT_SIZE_LABELS, type TextSize } from '@/lib/accounts/text-size';
import { applyTextSize } from '@/lib/accounts/text-size-cookie';
import { NETWORK_ERROR } from '@/lib/messages';
import { setTextSizeAction } from './text-size-action';

const OPTIONS = TEXT_SIZES.map((s) => ({ value: s, label: TEXT_SIZE_LABELS[s] }));

/**
 * Tamaño de letra (diseño 12, "Cómo se ve el panel"): las tres opciones en el Segmented del kit; las flechas
 * solo mueven el foco (selectOnFocus={false}) porque cada elección se guarda. La letra cambia al tocar,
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
      <Segmented options={OPTIONS} value={value} onChange={choose} labelledBy={labelId} selectOnFocus={false} className="self-start" />
      <FieldMessage id={msgId}>{error}</FieldMessage>
      <p className="text-base text-muted-foreground">Se queda así cada vez que entres, desde cualquier teléfono o computadora.</p>
    </div>
  );
}
