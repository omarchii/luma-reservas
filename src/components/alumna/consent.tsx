import { Check } from 'lucide-react';
import { AFieldError } from '@/components/alumna/field';

type Props = {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  /** El texto del permiso. Puede llevar una liga: va fuera del control, dentro de la etiqueta. */
  children: React.ReactNode;
};

/**
 * La casilla del permiso (`.casilla` de linea.css): 24 px, radio 8, marcada en carbón, en un renglón de 44 px de alto
 * como mínimo (`min-height:44px`). Por dentro es una casilla del navegador: se marca con el teclado y con el texto, y
 * el lector de pantalla la lee como tal. Con error, borde y aro de 1 px en tierra (`.perm.falta .casilla>i`).
 * Su error va a 16 px del renglón (I15): 8 del gap más 8 de `mt-2`.
 */
export function AConsent({ id, checked, onChange, error, children }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-11 items-start gap-3">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="peer sr-only"
        />
        <label
          htmlFor={id}
          aria-hidden
          className="mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-[8px] border border-(--a-field) text-transparent transition-colors duration-300 peer-checked:border-ink peer-checked:bg-ink peer-checked:text-background peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background peer-aria-invalid:border-em peer-aria-invalid:shadow-[0_0_0_1px_var(--em)] motion-reduce:transition-none"
        >
          <Check className="size-4" strokeWidth={2.4} />
        </label>
        <label htmlFor={id} className="min-w-0 cursor-pointer text-sm leading-normal text-(--a-txt2)">
          {children}
        </label>
      </div>
      {error ? <AFieldError id={`${id}-error`} className="mt-2">{error}</AFieldError> : null}
    </div>
  );
}
