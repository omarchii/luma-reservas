"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { Lock } from "lucide-react"
import { cn } from "@/lib/utils"

// Kit P3 (.switch). Medidas en px para que no crezcan con la letra grande.
// Pista de 56x32 y bola de 26px a 3px del borde que se mueve 24px con resorte.
// Apagado: claro (hundido con borde --field); encendido: carbón.
// Al presionar, la bola se estira a 31px. El after: agranda el área táctil a 64x48.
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
          "peer group/switch relative inline-flex h-8 w-14 shrink-0 items-center rounded-full bg-sunk px-[3px] shadow-[inset_0_0_0_1.5px_var(--field)] transition-[background-color,box-shadow] duration-[var(--t-base)] outline-none after:absolute after:-inset-x-1 after:-inset-y-2 focus-visible:ring-2 focus-visible:ring-[var(--em)] focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:shadow-[inset_0_0_0_2px_var(--err)] data-checked:bg-primary data-checked:shadow-none data-disabled:cursor-not-allowed data-disabled:opacity-45 motion-reduce:transition-none",
          className
        )}
        {...props}
      >
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="pointer-events-none block h-[26px] w-[26px] translate-x-0 rounded-full bg-[var(--field)] shadow-[0_1px_3px_rgba(0,0,0,.3)] [transition:translate_var(--t-sheet)_var(--e-spring),width_var(--t-fast),background-color_var(--t-fast)] group-active/switch:w-[31px] data-checked:translate-x-6 data-checked:bg-surface group-active/switch:data-checked:translate-x-[19px] group-data-disabled/switch:w-[26px] group-data-disabled/switch:data-checked:translate-x-6 motion-reduce:transition-none"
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
