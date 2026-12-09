import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Estados de la línea (spec del panel, parte 1, sección 3; decisión 3): letra y línea fina, sin fondo de color.
// accent y err en tierra; los demás en carbón. Los nombres viejos (default, secondary, destructive, outline) siguen.
const LINEA = "bg-transparent shadow-[inset_0_0_0_1px_var(--line)]"
const NEUTRAL = `${LINEA} text-ink`
const ACCENT = `${LINEA} text-em`
const ERR = `${LINEA} text-em`

const badgeVariants = cva(
  "group/badge inline-flex min-h-7 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border-0 px-[11px] py-[3px] text-sm leading-[1.2] font-medium whitespace-nowrap transition-colors duration-[var(--t-fast)] focus-visible:ring-2 focus-visible:ring-[var(--em)] focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&>svg]:pointer-events-none [&>svg]:size-4!",
  {
    variants: {
      variant: {
        neutral: NEUTRAL,
        accent: ACCENT,
        ok: NEUTRAL,
        warn: NEUTRAL,
        err: ERR,
        // Solo contorno, marcado (kit .pill.line).
        line: "bg-transparent text-ink shadow-[inset_0_0_0_1px_var(--line-2)]",
        // Nombres anteriores.
        default: ACCENT,
        secondary: NEUTRAL,
        destructive: ERR,
        outline: "bg-transparent text-ink shadow-[inset_0_0_0_1px_var(--line-2)]",
        ghost: "bg-transparent text-ink [a]:hover:text-em",
        link: "bg-transparent px-0 text-em underline underline-offset-4 hover:decoration-2",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
