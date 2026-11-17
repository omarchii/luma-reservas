'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type Props = Omit<React.ComponentProps<'input'>, 'type'>;

export function PasswordInput({ className, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} className={cn('pr-28', className)} />
      <button
        type="button"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex h-12 items-center gap-1.5 rounded-lg px-3 text-base text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Icon aria-hidden className="size-5" />
        {visible ? 'Ocultar' : 'Mostrar'}
      </button>
    </div>
  );
}
