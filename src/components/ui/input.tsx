import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-13 w-full min-w-0 rounded-[1rem] bg-surface px-4 text-base text-ink shadow-[inset_0_0_0_1px_var(--line-2)] transition-[box-shadow,opacity] duration-200 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-base file:font-medium file:text-foreground placeholder:text-muted-ink placeholder:opacity-80 focus:shadow-[inset_0_0_0_1.5px_var(--ink)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-(--em) disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 read-only:shadow-[inset_0_0_0_1px_var(--line)] read-only:text-muted-ink aria-invalid:shadow-[inset_0_0_0_1.5px_var(--em)] aria-invalid:focus:shadow-[inset_0_0_0_1.5px_var(--em)] motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

export { Input }
