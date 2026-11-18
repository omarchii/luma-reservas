'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { applyPaste, counterTone } from '@/lib/content/limits';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  multiline?: boolean;
  hint?: string;
  error?: string;
  readOnly?: boolean;
  type?: 'text' | 'tel';
  onBlur?: () => void;
  /** Se está guardando: se anuncia, pero se puede seguir escribiendo. */
  busy?: boolean;
  /** Otro texto que describe el campo (por ejemplo, el título de su sección cuando se repite en la página). */
  describedBy?: string;
};

/** Campo con contador ("142 de 180") que no deja escribir de más y avisa si recortó algo pegado. */
export function LimitedField({ id, label, value, onChange, max, multiline, hint, error, readOnly, type = 'text', onBlur, busy, describedBy: extraDescribedBy }: Props) {
  // El aviso de recorte vale solo para el texto que quedó al pegar: si se escribe algo más
  // o el valor cambia desde fuera, deja de mostrarse.
  const [trim, setTrim] = useState<{ text: string; forValue: string } | null>(null);
  const notice = trim && trim.forValue === value ? trim.text : null;
  const tone = counterTone(value.length, max);

  function handleChange(next: string) {
    setTrim(null);
    onChange(next);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const el = e.currentTarget;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const r = applyPaste(value, e.clipboardData.getData('text'), start, end, max);
    if (!r.trimmed) {
      setTrim(null);
      return;
    }
    e.preventDefault();
    // El cursor queda justo después de lo pegado que sí cupo.
    const caret = r.value.length - (value.length - end);
    onChange(r.value);
    setTrim({ text: `Se recortó a ${max} letras, revisa cómo quedó.`, forValue: r.value });
    requestAnimationFrame(() => el.setSelectionRange(caret, caret));
  }

  const describedBy = [extraDescribedBy, hint && `${id}-hint`, !readOnly && `${id}-count`, notice && `${id}-notice`, error && `${id}-error`]
    .filter(Boolean)
    .join(' ');
  const common = {
    id,
    value,
    maxLength: max,
    readOnly,
    onBlur,
    onPaste: handlePaste,
    'aria-invalid': error ? true : undefined,
    'aria-busy': busy || undefined,
    'aria-describedby': describedBy || undefined,
  } as const;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-base text-muted-foreground">
          {hint}
        </p>
      )}
      {multiline ? (
        <Textarea {...common} rows={4} onChange={(e) => handleChange(e.target.value)} />
      ) : (
        <Input {...common} type={type} autoComplete="off" onChange={(e) => handleChange(e.target.value)} />
      )}
      {!readOnly && (
        <p
          id={`${id}-count`}
          className={cn(
            'self-end text-base tabular-nums',
            tone === 'normal' && 'text-muted-foreground',
            tone === 'near' && 'font-medium text-primary',
            tone === 'full' && 'font-medium text-destructive',
          )}
        >
          {value.length} de {max}
        </p>
      )}
      {/* Siempre montado y visible (vacío no ocupa lugar) para que el lector de pantalla anuncie el aviso. */}
      <p id={`${id}-notice`} role="status" className="font-medium text-primary empty:-mt-2">
        {notice ?? ''}
      </p>
      {error && (
        <p id={`${id}-error`} className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
