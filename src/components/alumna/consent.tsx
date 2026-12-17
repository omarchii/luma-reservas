import { Check } from 'lucide-react';
import { AFieldError } from '@/components/alumna/field';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  /**
   * Un texto corto, de un renglón (Términos al crear la cuenta, `.ga-ter`): el cuadro va al centro de su renglón y se toca
   * en 44 px, la palomita entra creciendo y el error queda a 8 px del renglón y a 16 de lo que siga.
   */
  short?: boolean;
  /**
   * El error a 10 px del renglón y no a 16: la casilla de Conócete en el alta (`h-con-*` de la 4c, `.pv-q{gap:10px}`
   * sin margen). Tu salud de la cuenta sigue con los 16 del 2f.
   */
  cerca?: boolean;
  /**
   * De 768 para arriba, el aviso cuelga de la casilla (Tu salud de la cuenta, `i-avc-*`): el renglón mide lo que su cuadro
   * (24, sin los 44) y el aviso va 10 abajo; si el texto cabe en un renglón, queda a 13 de él. Se sigue tocando en 44 de
   * alto (`::before` de 10 arriba y abajo). Va con `cerca`.
   */
  cuelga?: boolean;
  /** Sin marcarla no se puede seguir: el lector de pantalla lo dice («obligatorio»). */
  required?: boolean;
  /** Cómo la nombra el lector de pantalla, si el texto lleva ligas (que dicen «se abre en otra pestaña»). */
  label?: string;
  /** El texto del permiso. Puede llevar una liga: va fuera del control, dentro de la etiqueta. */
  children: React.ReactNode;
  /** Para la caja de afuera (p. ej. quitar el margen de abajo del aviso con `short` donde no cuenta). */
  className?: string;
};

/**
 * La casilla del permiso (`.casilla` de linea.css): 24 px, radio 8, marcada en carbón, en un renglón de 44 px de alto
 * como mínimo (`min-height:44px`). Por dentro es una casilla del navegador: se marca con el teclado y con el texto, y
 * el lector de pantalla la lee como tal. Con error, borde y aro de 1 px en tierra (`.perm.falta .casilla>i`).
 * Su error va a 16 px del renglón (I15): 8 del gap más 8 de `mt-2`. Con `cerca`, a 10 (8 más 2). Con `short`, a 8.
 * Una liga dentro del texto se abre sin marcar la casilla (así lo hace el navegador).
 */
export function AConsent({ id, checked, onChange, error, short, cerca, cuelga, required, label, children, className }: Props) {
  return (
    <div className={cn('flex flex-col gap-2', short && error && 'mb-2', className)}>
      {/* Con `short` (solo Términos de Tus datos), a 360 el texto va en un renglón: 8 del cuadro al texto y la letra un poco
          más junta (`.tel.a360 .ln.gl-dat .ga-ter .casilla{gap:8px;letter-spacing:-.01em}` de mas-3e-l.css). */}
      <div className={cn('flex min-h-11 gap-3', short ? 'items-center max-[380px]:gap-2 max-[380px]:tracking-[-.01em]' : 'items-start', cuelga && 'md:min-h-6')}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-label={label}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="peer sr-only"
        />
        <label
          htmlFor={id}
          aria-hidden
          className={cn(
            'grid size-6 shrink-0 cursor-pointer place-items-center rounded-[8px] border border-(--a-field) text-transparent transition-colors duration-300 peer-checked:border-ink peer-checked:bg-ink peer-checked:text-background peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background peer-aria-invalid:border-em peer-aria-invalid:shadow-[0_0_0_1px_var(--em)] motion-reduce:transition-none',
            short
              ? 'relative before:absolute before:-inset-2.5 [&>svg]:scale-50 [&>svg]:opacity-0 [&>svg]:transition-[scale,opacity] [&>svg]:duration-200 [&>svg]:ease-out peer-checked:[&>svg]:scale-100 peer-checked:[&>svg]:opacity-100 motion-reduce:[&>svg]:transition-none'
              : cn('mt-0.5', cuelga && 'md:mt-0'),
          )}
        >
          <Check className="size-4" strokeWidth={2.4} />
        </label>
        <label
          htmlFor={id}
          className={cn(
            'min-w-0 cursor-pointer text-sm leading-normal text-(--a-txt2)',
            // El toque de 44 sobre el renglón de 24: del cuadro (36 a la izquierda: 24 más los 12 del hueco) a la orilla. La
            // liga del texto va encima (`relative`, después en el árbol): si no, el `::before` se queda con su toque y la casilla se marca.
            cuelga && 'md:relative md:before:absolute md:before:-inset-y-2.5 md:before:right-0 md:before:-left-9 md:[&_a]:relative',
          )}
        >
          {children}
        </label>
      </div>
      {error ? <AFieldError id={`${id}-error`} className={short ? undefined : cerca ? 'mt-0.5' : 'mt-2'}>{error}</AFieldError> : null}
    </div>
  );
}
