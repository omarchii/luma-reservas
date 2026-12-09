"use client"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { cn } from "@/lib/utils"
import { CheckIcon } from "lucide-react"

function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative flex size-6 shrink-0 items-center justify-center rounded-[7px] border-[1.5px] border-(--line-2) bg-surface text-primary-foreground transition-[background-color,border-color,transform] duration-[var(--t-fast)] outline-none after:absolute after:-inset-x-3 after:-inset-y-3 hover:border-ink active:scale-[.92] focus-visible:ring-2 focus-visible:ring-[var(--em)] focus-visible:ring-offset-2 focus-visible:ring-offset-background group-has-disabled/field:opacity-45 data-disabled:cursor-not-allowed data-disabled:opacity-45 aria-invalid:border-(--em) aria-invalid:ring-2 aria-invalid:ring-(--em)/25 data-checked:border-primary data-checked:bg-primary motion-reduce:transition-none motion-reduce:active:scale-100",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-[18px] [&>svg]:stroke-[2.5]"
      >
        <CheckIcon
        />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
