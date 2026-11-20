import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Kit P3 (.pill): pastilla de 28px de alto, letra de 14px con peso 500, texto sobre su tinte.
// Los nombres viejos (default, secondary, destructive, outline) siguen funcionando.
const NEUTRAL = "bg-tint text-ink"
const ACCENT = "bg-accent text-accent-foreground"
const ERR = "bg-err-soft text-err-ink"

const badgeVariants = cva(
  "group/badge inline-flex min-h-7 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border-0 px-[11px] py-[3px] text-sm leading-[1.2] font-medium whitespace-nowrap transition-colors duration-[var(--t-fast)] focus-visible:ring-2 focus-visible:ring-[var(--em)] focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&>svg]:pointer-events-none [&>svg]:size-4!",
  {
    variants: {
      variant: {
        neutral: NEUTRAL,
        accent: ACCENT,
        ok: "bg-ok-soft text-ok",
        warn: "bg-warn-soft text-warn",
        err: ERR,
        // Solo contorno (kit .pill.line).
        line: "bg-transparent text-ink shadow-[inset_0_0_0_1px_var(--field)]",
        // Nombres anteriores.
        default: ACCENT,
        secondary: NEUTRAL,
        destructive: ERR,
        outline: "bg-transparent text-ink shadow-[inset_0_0_0_1px_var(--field)]",
        ghost: "bg-transparent text-ink [a]:hover:bg-tint",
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
