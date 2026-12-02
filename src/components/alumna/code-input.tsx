'use client';

import { cn } from '@/lib/utils';

const LENGTH = 6;

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Al escribir el sexto número. */
  onComplete: (value: string) => void;
  disabled?: boolean;
  /** El código no era: las casillas van en tierra. */
  error?: boolean;
  /** Sube con cada error, para que las casillas se sacudan otra vez. */
  shake?: number;
  /** El id del mensaje de error, si lo hay. */
  errorId?: string;
  /** Apagadas (al 50 %): el código ya no sirve y toca pedir otro. */
  dim?: boolean;
};

/**
 * Seis casillas para el código (`.cod` de linea.css). Por dentro es un solo campo, transparente y encima de
 * las casillas: así el teléfono ofrece pegar el código del correo y el lector de pantalla lee un campo.
 */
export function ACodeInput({ value, onChange, onComplete, disabled, error, shake = 0, errorId, dim }: Props) {
  return (
    <div className={cn('relative', dim && 'opacity-50')}>
      <label htmlFor="codigo" className="sr-only">
        Tu código de 6 números
      </label>
      <input
        id="codigo"
        value={value}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, LENGTH);
          onChange(next);
          if (next.length === LENGTH && next !== value) onComplete(next);
        }}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        disabled={disabled}
        autoFocus
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={cn("peer absolute inset-0 z-10 size-full cursor-text text-base opacity-0", dim ? "disabled:cursor-not-allowed" : "disabled:cursor-progress")}
      />
      {/* La key cambia con cada error: así la animación de sacudirse corre otra vez. */}
      <div aria-hidden key={shake} className={cn('flex gap-2 peer-focus:[&>[data-next]]:shadow-[0_0_0_2px_var(--ink)]', shake > 0 && error && 'a-tiembla', (error || value.length === LENGTH) && 'peer-focus-visible:[&>span]:shadow-[0_0_0_2px_var(--ink)]')}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <span
            key={i}
            data-next={!disabled && !error && i === value.length ? '' : undefined}
            className={cn(
              'grid h-[60px] min-w-0 flex-1 place-items-center rounded-[16px] border bg-(--a-card) font-heading text-2xl leading-none text-ink transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none',
              error ? 'border-em' : value[i] ? 'border-ink' : 'border-(--a-field)',
            )}
          >
            {value[i] ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
}
