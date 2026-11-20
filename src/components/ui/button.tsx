import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Spinner } from "@/components/publish/spinner"
import { cn } from "@/lib/utils"

// Kit P3 (.btn): píldora, letra de 16px con peso 500, se encoge a .97 al presionar.
// Deshabilitado: fondo hundido con texto apagado, salvo mientras carga (aria-busy),
// que conserva el color de su variante.
const SOLID_DISABLED =
  "disabled:not-aria-busy:bg-sunk disabled:not-aria-busy:text-muted-foreground disabled:not-aria-busy:shadow-[inset_0_0_0_1px_var(--line)] disabled:not-aria-busy:border-transparent"

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-transparent bg-clip-padding font-medium tracking-[.01em] whitespace-nowrap no-underline outline-none select-none transition-[transform,background-color,color,box-shadow,border-color] duration-[var(--t-press)] ease-[var(--e-out)] active:not-aria-[haspopup]:scale-[.97] focus-visible:ring-2 focus-visible:ring-[var(--em)] focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:active:not-aria-[haspopup]:scale-100 aria-busy:cursor-progress aria-busy:active:not-aria-[haspopup]:scale-100 motion-reduce:transition-none motion-reduce:active:not-aria-[haspopup]:scale-100 aria-invalid:ring-2 aria-invalid:ring-err [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        // Principal: carbón con texto marfil; tierra bajo el cursor.
        default: cn(
          "bg-primary text-primary-foreground not-disabled:not-aria-busy:hover:bg-[var(--primary-hover)]",
          SOLID_DISABLED
        ),
        // Secundario: superficie con borde suave.
        secondary: cn(
          "border-border bg-surface text-ink not-disabled:not-aria-busy:hover:border-ink not-disabled:not-aria-busy:hover:bg-tint aria-expanded:bg-tint",
          SOLID_DISABLED
        ),
        // Suave (kit .btn.soft): tinte claro sin borde; filo de tinta bajo el cursor.
        tint: cn(
          "bg-tint text-ink not-disabled:not-aria-busy:hover:bg-sunk not-disabled:not-aria-busy:hover:shadow-[inset_0_0_0_1.5px_var(--ink)] aria-expanded:bg-sunk",
          SOLID_DISABLED
        ),
        // Contorno (kit .btn.ghost, "Cancelar"): borde de 1.5px en tinta; se invierte bajo el cursor.
        outline: cn(
          "bg-transparent text-ink shadow-[inset_0_0_0_1.5px_var(--ink)] not-disabled:not-aria-busy:hover:bg-ink not-disabled:not-aria-busy:hover:text-background aria-expanded:bg-ink aria-expanded:text-background",
          SOLID_DISABLED
        ),
        // Botón de texto (kit .btn.quiet).
        ghost:
          "bg-transparent text-em not-disabled:not-aria-busy:hover:bg-accent not-disabled:not-aria-busy:hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground disabled:opacity-45",
        // Peligro (kit .btn.danger).
        destructive: cn(
          "bg-err text-white not-disabled:not-aria-busy:hover:bg-err-ink",
          SOLID_DISABLED
        ),
        // Enlace (kit .link): subrayado fino que engrosa bajo el cursor.
        link: "h-auto! min-h-11 rounded-md px-0! text-em underline decoration-1 underline-offset-4 not-disabled:not-aria-busy:hover:text-accent-foreground not-disabled:not-aria-busy:hover:decoration-2 active:not-aria-[haspopup]:scale-100 disabled:opacity-45",
      },
      size: {
        default:
          "h-12 px-6 text-base md:h-11 has-data-[icon=inline-end]:pr-5 has-data-[icon=inline-start]:pl-5",
        sm: "h-11 gap-1.5 px-[18px] text-base [&_svg:not([class*='size-'])]:size-4",
        lg: "h-14 px-[30px] text-[17px]",
        icon: "size-12 md:size-11",
        "icon-sm": "size-11",
        "icon-lg": "size-14",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  loading = false,
  disabled,
  focusableWhenDisabled,
  children,
  ...props
}: ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    /** Muestra la rueda de "cargando", marca aria-busy y deshabilita el botón sin quitarle su nombre. */
    loading?: boolean
  }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      // Mientras carga, el botón sigue enfocable (aria-disabled en vez de disabled)
      // para que el foco no se pierda y el lector anuncie aria-busy.
      focusableWhenDisabled={(loading && !disabled) || focusableWhenDisabled}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && (
        <Spinner className="size-[18px] border-[2.5px] border-current border-r-transparent" />
      )}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
