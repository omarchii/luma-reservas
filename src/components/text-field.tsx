'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'email' | 'url' | 'tel';
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  hint?: string;
  error?: string;
  readOnly?: boolean;
  maxLength?: number;
  /** Se está guardando: se anuncia, pero se puede seguir escribiendo. */
  busy?: boolean;
};

/** Campo sin contador, para lo que no se ve en la web o no tiene límite de diseño. */
export function TextField({ id, label, value, onChange, type = 'text', inputMode, hint, error, readOnly, maxLength = 300, busy }: Props) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-base text-muted-foreground">
          {hint}
        </p>
      )}
      <Input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        maxLength={maxLength}
        readOnly={readOnly}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-busy={busy || undefined}
        aria-describedby={describedBy}
        className="read-only:bg-muted"
      />
      {error && (
        <p id={`${id}-error`} className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
