'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type Props = Omit<React.ComponentProps<'input'>, 'type' | 'id'> & {
  id: string;
  /**
   * Nombre fijo del botón "Mostrar" (empieza con lo que se ve). Si hay dos en la misma pantalla, cada uno
   * dice cuál muestra, por ejemplo "Mostrar la contraseña nueva". Si está mostrada lo dice aria-pressed.
   */
  showLabel?: string;
};

export function PasswordInput({ className, id, showLabel = 'Mostrar contraseña', ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input {...props} id={id} type={visible ? 'text' : 'password'} className={cn('pr-28', className)} />
      <button
        type="button"
        aria-label={showLabel}
        aria-pressed={visible}
        aria-controls={id}
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex h-13 items-center gap-1.5 rounded-lg px-3 text-base text-ink hover:text-em outline-none focus-visible:ring-2 focus-visible:ring-(--em)"
      >
        <Icon aria-hidden className="size-5" />
        Mostrar
      </button>
    </div>
  );
}
