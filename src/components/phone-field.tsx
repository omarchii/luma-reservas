'use client';

import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { usePhoneInput } from '@/components/use-phone-input';
import { describedBy } from '@/lib/aria-campo';
import { callingCode, sharesCode, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  label: string;
  /** "+52 998 407 8307" o solo dígitos con lada ("529984078307"). */
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  readOnly?: boolean;
  busy?: boolean;
  onBlur?: () => void;
};

/**
 * Teléfono con su país: la lada se elige y el número se acomoda solo con sus espacios. Los dígitos de más no
 * entran (sin contador a la vista). La lista de países es la del sistema: en el celular sale grande y cómoda.
 */
export function PhoneField({ id, label, value, onChange, hint, error, readOnly, busy, onBlur }: Props) {
  const [prefer, setPrefer] = useState<CountryCode>(() => splitPhone(value).country);
  const { country, shown, options, onClient, input, type, pick } = usePhoneInput({ value, onChange, prefer, setPrefer });

  const ids = describedBy(hint && `${id}-hint`, error && `${id}-error`);
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-base text-muted-foreground">
          {hint}
        </p>
      )}
      <div
        className={cn(
          'flex h-12 w-full overflow-hidden rounded-(--r-m) border-[1.5px] border-(--field) bg-surface transition-[border-color,box-shadow] duration-(--t-fast) hover:border-ink has-[input:focus-visible,select:focus-visible]:border-ink has-[input:focus-visible,select:focus-visible]:shadow-[0_0_0_3px_var(--bg),0_0_0_6px_var(--em)] motion-reduce:transition-none',
          error && 'border-err ring-[3px] ring-err/25',
          readOnly && 'border-border bg-sunk text-muted-foreground',
        )}
      >
        <div className={cn('relative flex shrink-0 items-center gap-1 border-r border-border pr-2 pl-3', !readOnly && 'bg-tint')}>
          {sharesCode(country) && (
            <span aria-hidden className="text-sm font-medium text-muted-foreground">
              {country}
            </span>
          )}
          <span aria-hidden className="text-[15px] tabular-nums">
            +{callingCode(country)}
          </span>
          {!readOnly && <ChevronDown aria-hidden className="size-3.5 text-muted-foreground" />}
          <select
            aria-label="Lada del país"
            value={country}
            disabled={readOnly}
            onChange={(e) => pick(e.target.value as CountryCode)}
            onBlur={onBlur}
            className="absolute inset-0 w-full cursor-pointer appearance-none bg-surface text-base text-ink opacity-0 disabled:cursor-default"
          >
            {!onClient && <option value={country}>{country}</option>}
            {options.map((o) => (
              <option key={o.code} value={o.code}>
                {`${o.name} (+${o.calling})`}
              </option>
            ))}
          </select>
        </div>
        <input
          ref={input}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={shown}
          readOnly={readOnly}
          onChange={type}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-busy={busy || undefined}
          aria-describedby={ids}
          className="min-w-0 flex-1 bg-transparent px-3.5 text-base tabular-nums outline-none"
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="font-medium text-err">
          {error}
        </p>
      )}
    </div>
  );
}
