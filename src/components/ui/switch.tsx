"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { Lock } from "lucide-react"
import { cn } from "@/lib/utils"

// Interruptor de la línea (b3-sw, p3-linea.css:57-62): 52x32; apagado marfil con línea marcada y bolita gris de 24,
// prendido carbón con la bolita marfil corrida 20 (corre en .2 s, p5-v2.css:256-257). El after: agranda el área de toque.
function Switch({
  className,
  showState = false,
  checked,
  disabled,
  ...props
}: SwitchPrimitive.Root.Props & {
  /** Muestra "Sí" / "No" junto al interruptor, para que no dependa solo del color. */
  showState?: boolean
}) {
  const isOn = Boolean(checked)
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <SwitchPrimitive.Root
        data-slot="switch"
        checked={checked}
        disabled={disabled}
        className={cn(
          "peer group/switch relative inline-flex h-8 w-13 shrink-0 items-center rounded-full bg-background px-1 shadow-[inset_0_0_0_1.5px_var(--line-2)] transition-[background-color,box-shadow] duration-200 outline-none after:absolute after:-inset-1.5 focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:shadow-[inset_0_0_0_1.5px_var(--em)] data-checked:bg-primary data-checked:shadow-none data-disabled:cursor-not-allowed data-disabled:opacity-45 motion-reduce:transition-none",
          className
        )}
        {...props}
      >
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="pointer-events-none block size-6 rounded-full bg-(--line-2) transition-[translate,background-color] duration-200 ease-ui data-checked:translate-x-5 data-checked:bg-background motion-reduce:transition-none"
        />
      </SwitchPrimitive.Root>
      {disabled && <Lock className="size-4 text-muted-foreground" aria-hidden />}
      {showState && (
        <span aria-hidden className="w-7 text-base font-medium">
          {isOn ? "Sí" : "No"}
        </span>
      )}
    </span>
  )
}

export { Switch }
