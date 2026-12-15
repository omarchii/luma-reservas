'use client';

import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSignOut } from '@/lib/hooks/use-sign-out';
import { cn } from '@/lib/utils';

/**
 * "Cerrar sesión": cierra la sesión en este navegador y lleva a Entrar. Su forma y cuándo se quita el ícono los pone quien
 * lo usa (`BOTON` e `ICONO`, sessions-card.tsx).
 */
export function SignOutButton({ className, iconClassName }: { className?: string; iconClassName?: string }) {
  const { signOut, leaving } = useSignOut();
  return (
    <Button variant="outline" onClick={signOut} loading={leaving} className={className}>
      {!leaving && <LogOut aria-hidden className={cn('size-[1.125rem]', iconClassName)} />}
      Cerrar sesión
    </Button>
  );
}
