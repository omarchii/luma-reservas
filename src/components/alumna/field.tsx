import { Info, type LucideIcon } from 'lucide-react';
import { describedBy } from '@/lib/aria-campo';
import { cn } from '@/lib/utils';

/** El campo de la línea: pastilla blanca de 54 px con borde fino (`.inp` de linea.css). */
export const A_INPUT =
  'h-[54px] w-full min-w-0 rounded-full border border-(--a-field) bg-(--a-card) px-5 text-base text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-ink/60 hover:border-ink focus-visible:border-ink focus-visible:shadow-[0_0_0_2px_var(--ink)] aria-invalid:border-em aria-invalid:shadow-[0_0_0_1px_var(--em)] aria-invalid:focus-visible:border-ink aria-invalid:focus-visible:shadow-[0_0_0_2px_var(--ink)] motion-reduce:transition-none';

/** La misma pieza para una lista (`select-chevron` está en globals.css). */
export const A_SELECT = cn(A_INPUT, 'select-chevron appearance-none pr-10 pl-4');

/** El cuadro para escribir varias líneas. */
export const A_AREA = cn(A_INPUT, 'h-auto min-h-[84px] resize-none rounded-[20px] py-3.5');

/** La etiqueta: 14 px y 500, con su ícono de línea a la izquierda si lo lleva. */
export function ALabel({ htmlFor, icon: Icon, children }: { htmlFor: string; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="flex items-center gap-1.5 text-sm leading-[21px] font-medium text-ink">
      {Icon ? <Icon aria-hidden className="size-[15px] shrink-0" strokeWidth={1.6} /> : null}
      {children}
    </label>
  );
}

/**
 * Lo que falta o está mal en un campo: debajo de él, con un ícono y en tierra (sin caja de color). `.campo-m` de
 * mas.css: el ícono arriba, junto al primer renglón (2 px abajo), y a 6 px del texto, también si el texto da dos renglones.
 * El texto va a la izquierda aunque el padre centre (`.campo-m{text-align:left}`): si no, con dos renglones el ícono se
 * queda en la orilla y el texto al centro, separados.
 */
export function AFieldError({ id, icon: Icon = Info, className, textClassName, children }: { id: string; icon?: LucideIcon; className?: string; /** Para el `<span>` del texto. */ textClassName?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className={cn('flex items-start gap-1.5 text-left text-sm leading-[1.4] font-medium text-em', className)}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
      <span className={cn('min-w-0', textClassName)}>{children}</span>
    </p>
  );
}

export function AInput({ className, ...props }: React.ComponentProps<'input'>) {
  return <input className={cn(A_INPUT, className)} {...props} />;
}

type FieldProps = Omit<React.ComponentProps<'input'>, 'id'> & { id: string; label: string; icon?: LucideIcon; error?: string };

/** Etiqueta, campo y, si lo hay, su error debajo (lo anuncia el lector de pantalla). */
export function AField({ id, label, icon, error, ...input }: FieldProps) {
  return (
    // `data-campo`: Tus datos le cambia el aire entre rótulo, campo y aviso cuando hay avisos (`.gl-err .campo`).
    <div data-campo="" className="flex min-w-0 flex-col gap-2">
      <ALabel htmlFor={id} icon={icon}>
        {label}
      </ALabel>
      <AInput id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(error && `${id}-error`)} {...input} />
      {error ? <AFieldError id={`${id}-error`}>{error}</AFieldError> : null}
    </div>
  );
}
