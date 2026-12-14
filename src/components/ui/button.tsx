import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Aro } from "@/components/publish/spinner"
import { cn } from "@/lib/utils"

// Botones de la línea (libre-c.css:16-27): píldora de 48, 15/500; se hunden a .975 al apretar (libre-d.css:536),
// el de ícono a .94 (p5-v2.css:277), en .16 s (p5-v2.css:275). Los nombres viejos siguen; secondary, outline y tint
// ya se ven igual (se quitan en el paso 6, decisión 16). Sin orilla: el relleno llena los 48 de alto (bloque 11, punto 7;
// antes una orilla transparente con bg-clip-padding lo dejaba en 46). Ninguna variante usa orilla: las secundarias, sombra por dentro.
// Secundario (libre-c.css:18, 21): sin fondo y con línea marcada; al pasar el ratón, letra y línea en tierra.
const SECUNDARIO =
  "bg-transparent text-ink shadow-[inset_0_0_0_1px_var(--line-2)] not-disabled:not-aria-busy:hover:text-em not-disabled:not-aria-busy:hover:shadow-[inset_0_0_0_1px_var(--em)] aria-expanded:text-em disabled:not-aria-busy:opacity-50 aria-disabled:not-aria-busy:opacity-50"

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap no-underline outline-none select-none transition-[scale,background-color,color,box-shadow] duration-[160ms] ease-ui active:not-aria-[haspopup]:scale-[.975] focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:active:not-aria-[haspopup]:scale-100 aria-busy:cursor-progress aria-busy:active:not-aria-[haspopup]:scale-100 motion-reduce:transition-none motion-reduce:active:not-aria-[haspopup]:scale-100 aria-invalid:ring-2 aria-invalid:ring-(--em) [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        // Principal: carbón con letra marfil; tierra bajo el cursor (libre-c.css:17, 20); apagado a .38 (p1-linea.css:10).
        default:
          "bg-primary text-primary-foreground not-disabled:not-aria-busy:hover:bg-[var(--primary-hover)] disabled:not-aria-busy:opacity-38 aria-disabled:not-aria-busy:opacity-38",
        secondary: SECUNDARIO,
        outline: SECUNDARIO,
        tint: SECUNDARIO,
        // Botón de texto sin raya: carbón, tierra bajo el cursor.
        ghost: "bg-transparent text-ink not-disabled:not-aria-busy:hover:text-em aria-expanded:text-em disabled:not-aria-busy:opacity-50 aria-disabled:not-aria-busy:opacity-50",
        // Lo que no tiene vuelta (p5-linea.css:350): letra y línea en #a23b2d, sin fondo.
        destructive:
          "bg-transparent text-irreversible shadow-[inset_0_0_0_1px_var(--irreversible)] disabled:not-aria-busy:opacity-50 aria-disabled:not-aria-busy:opacity-50",
        // De ícono (c-ib, libre-c.css:26-27; libre-d.css:254): círculo blanco con sombra de tarjeta, ícono carbón, tierra bajo el cursor.
        icono:
          "bg-surface text-ink shadow-card not-disabled:not-aria-busy:hover:text-em active:not-aria-[haspopup]:scale-[.94] disabled:not-aria-busy:opacity-50 aria-disabled:not-aria-busy:opacity-50",
        // Enlace (c-tx, libre-c.css:23, 25): 14/500 sin raya, tampoco en celular ni tableta (D-61); en computadora sale al pasar el
        // ratón (spec, sección 3, «Palabras»). La letra lleva ! porque el tamaño (default: 15) va después de la variante y, con
        // buttonVariants sin cn (las ligas de Entrar), quedarían las dos clases y decidiría el orden del CSS. Al apretar no se hunde:
        // se aclara a .6 (p5-v2.css:279). Mismos valores que LIGA (kit/renglon-dato.tsx), la liga suelta: si se cambia una, la otra.
        link: "h-auto! min-h-11 rounded-md px-0! text-[0.875rem]! text-ink decoration-(--line-2) decoration-1 underline-offset-4 not-disabled:not-aria-busy:hover:text-em lg:not-disabled:not-aria-busy:hover:underline active:not-aria-[haspopup]:scale-100 not-disabled:not-aria-busy:active:opacity-60 disabled:not-aria-busy:opacity-50 aria-disabled:not-aria-busy:opacity-50",
      },
      size: {
        default:
          "h-12 px-6 text-[0.9375rem] has-data-[icon=inline-end]:pr-5 has-data-[icon=inline-start]:pl-5",
        sm: "h-11 gap-1.5 px-[1.125rem] text-[0.9375rem] [&_svg:not([class*='size-'])]:size-4",
        lg: "h-14 px-[1.875rem] text-[1.0625rem]",
        icon: "size-11",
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
      {/* El aro del dibujo (bloque 11, punto 8): completo y tenue, con un tramo marcado. */}
      {loading && <Aro />}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
