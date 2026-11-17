"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { Lock } from "lucide-react"
import { cn } from "@/lib/utils"

// Medidas en px (no rem): la letra base del sitio es de 18px.
// Pista de 52x30, bola de 24px que se mueve 22px al encender.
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
          "peer group/switch relative inline-flex h-[30px] w-[52px] shrink-0 items-center rounded-full border-2 border-[#6b5f50] bg-card transition-colors outline-none after:absolute after:-inset-x-1 after:-inset-y-[9px] focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-checked:border-primary data-checked:bg-primary data-disabled:cursor-not-allowed",
          className
        )}
        {...props}
      >
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="pointer-events-none block size-6 translate-x-0 rounded-full bg-[#6b5f50] ring-0 transition-transform data-checked:translate-x-[22px] data-checked:bg-[#fffdf9]"
        />
      </SwitchPrimitive.Root>
      {disabled && <Lock className="size-4 text-muted-foreground" aria-hidden />}
      {showState && (
        <span aria-hidden className="w-6 text-sm font-medium">
          {isOn ? "Sí" : "No"}
        </span>
      )}
    </span>
  )
}

export { Switch }
