import * as React from 'react';
import { cn } from '@/lib/utils';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'min-h-32 w-full min-w-0 resize-y rounded-[1rem] bg-surface px-4 py-3.5 text-base leading-normal text-ink shadow-[inset_0_0_0_1px_var(--line-2)] transition-[box-shadow,opacity] duration-200 outline-none placeholder:text-muted-ink placeholder:opacity-80 focus:shadow-[inset_0_0_0_1.5px_var(--ink)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-(--em) disabled:cursor-not-allowed disabled:opacity-50 read-only:shadow-[inset_0_0_0_1px_var(--line)] read-only:text-muted-ink aria-invalid:shadow-[inset_0_0_0_1.5px_var(--em)] aria-invalid:focus:shadow-[inset_0_0_0_1.5px_var(--em)] motion-reduce:transition-none',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
