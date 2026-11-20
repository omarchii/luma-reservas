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
  onBlur?: () => void;
  autoComplete?: string;
};

/** Campo sin contador, para lo que no se ve en la web o no tiene límite de diseño. */
export function TextField({ id, label, value, onChange, type = 'text', inputMode, hint, error, readOnly, maxLength = 300, busy, onBlur, autoComplete = 'off' }: Props) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-base text-muted-foreground [overflow-wrap:anywhere]">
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
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-busy={busy || undefined}
        aria-describedby={describedBy}
        className="read-only:bg-muted"
      />
      {error && (
        <p id={`${id}-error`} className="font-medium text-err">
          {error}
        </p>
      )}
    </div>
  );
}
