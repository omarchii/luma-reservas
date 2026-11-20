import * as React from 'react';
import { cn } from '@/lib/utils';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'min-h-32 w-full min-w-0 resize-y rounded-[var(--r-m)] border-[1.5px] border-[var(--field)] bg-surface px-4 py-3.5 text-base leading-normal text-ink transition-[border-color,box-shadow,background-color] duration-[var(--t-fast)] outline-none placeholder:text-muted-foreground hover:border-ink focus-visible:border-ink focus-visible:ring-[3px] focus-visible:ring-accent disabled:cursor-not-allowed disabled:border-border disabled:bg-sunk disabled:text-muted-foreground read-only:border-border read-only:bg-sunk read-only:text-muted-foreground aria-invalid:border-err aria-invalid:ring-[3px] aria-invalid:ring-err/25 aria-invalid:focus-visible:ring-err/40 motion-reduce:transition-none',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
