import { cva, type VariantProps } from 'class-variance-authority';
import { Spinner } from '@/components/publish/spinner';
import { cn } from '@/lib/utils';

/**
 * El botón de la línea de la web (`.btn` de linea.css): pastilla carbón que pasa a tierra al pasar el cursor
 * o al tocarlo, o de contorno, que se llena de tierra. Se hunde un poco al tocarlo. `aButton(...)` da las
 * mismas clases para un <Link>.
 */
export const aButton = cva(
  [
    'inline-flex items-center justify-center gap-2 rounded-full border text-sm leading-[21px] font-medium whitespace-nowrap no-underline outline-none select-none',
    'transition-[background-color,border-color,color,transform] duration-300 ease-out active:scale-[.97]',
    'focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 aria-busy:cursor-progress aria-busy:active:scale-100',
    /* Apagado sin salir del orden de Tab (`apagado`): se ve igual que `disabled`. */
    'data-apagado:cursor-not-allowed data-apagado:opacity-50 data-apagado:active:scale-100',
    /* Ocupado: un poco más claro (`.btn.ocup` del diseño, opacity .82; el carbón se ve #504f4d sobre marfil). */
    'not-disabled:aria-busy:opacity-[.82]',
    'motion-reduce:transition-none motion-reduce:active:scale-100',
    '[&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        /** Lo principal: carbón con letra marfil. */
        primary: 'border-transparent bg-ink text-background not-disabled:not-aria-busy:not-data-apagado:hover:bg-em not-disabled:not-aria-busy:not-data-apagado:active:bg-em',
        /** De contorno: se llena de tierra. */
        outline:
          'border-ink bg-transparent text-ink not-disabled:not-aria-busy:not-data-apagado:hover:border-em not-disabled:not-aria-busy:not-data-apagado:hover:bg-em not-disabled:not-aria-busy:not-data-apagado:hover:text-background not-disabled:not-aria-busy:not-data-apagado:active:border-em not-disabled:not-aria-busy:not-data-apagado:active:bg-em not-disabled:not-aria-busy:not-data-apagado:active:text-background',
      },
      size: {
        md: 'min-h-12 px-8 py-[13px]',
        sm: 'min-h-11 px-6 py-[11px]',
      },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type Props = React.ComponentProps<'button'> &
  VariantProps<typeof aButton> & {
    loading?: boolean;
    /** El botón que falló: aro tierra (o borde tierra si es de contorno). Su aviso va abajo con <AButtonError>. */
    failed?: boolean;
    /**
     * Apagado con su porqué (A5): `aria-disabled` en vez de `disabled`, para que el teclado y el lector lleguen a él y
     * oigan la frase del porqué (va con `aria-describedby`). No se acciona y se ve igual que `disabled`.
     */
    apagado?: boolean;
  };

export function AButton({ className, variant, size, block, loading = false, failed = false, apagado = false, disabled, type = 'button', children, onClick, ...props }: Props) {
  return (
    <button
      type={type}
      className={cn(aButton({ variant, size, block }), failed && (variant === 'outline' ? 'border-em ring-1 ring-em focus-visible:ring-em' : 'ring-2 ring-em ring-offset-2 ring-offset-background focus-visible:ring-em'), className)}
      disabled={disabled}
      aria-disabled={loading || apagado || undefined}
      aria-busy={loading || undefined}
      data-apagado={(apagado && !loading) || undefined}
      data-failed={failed || undefined}
      onClick={(e) => (loading || apagado ? e.preventDefault() : onClick?.(e))} {...props}>
      {/* `.girando` del dibujo: un arco abierto de 16, sin pista, que da la vuelta en 0.8 s (2.4 s con «reducir movimiento»). */}
      {loading ? <Spinner className="size-4 border-2 border-current border-r-transparent [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]!" /> : null}
      {children}
    </button>
  );
}
