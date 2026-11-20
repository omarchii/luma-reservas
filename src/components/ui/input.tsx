import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-[var(--r-m)] border-[1.5px] border-[var(--field)] bg-surface px-4 py-1 text-base text-ink transition-[border-color,box-shadow,background-color] duration-[var(--t-fast)] outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-base file:font-medium file:text-foreground placeholder:text-muted-foreground hover:border-ink focus-visible:border-ink focus-visible:shadow-[0_0_0_3px_var(--bg),0_0_0_6px_var(--em)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-border disabled:bg-sunk disabled:text-muted-foreground read-only:border-border read-only:bg-sunk read-only:text-muted-foreground aria-invalid:border-err aria-invalid:ring-[3px] aria-invalid:ring-err/25 aria-invalid:focus-visible:border-err aria-invalid:focus-visible:ring-0 aria-invalid:focus-visible:shadow-[0_0_0_3px_var(--bg),0_0_0_6px_var(--err)] motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

export { Input }
