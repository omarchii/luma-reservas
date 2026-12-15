'use client';

import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSignOut } from '@/lib/hooks/use-sign-out';

/** "Cerrar sesión": cierra la sesión en este navegador y lleva a Entrar. Su forma la pone quien lo usa (`BOTON`, sessions-card.tsx). */
export function SignOutButton({ className }: { className?: string }) {
  const { signOut, leaving } = useSignOut();
  return (
    <Button variant="outline" onClick={signOut} loading={leaving} className={className}>
      {!leaving && <LogOut aria-hidden className="size-[1.125rem]" />}
      Cerrar sesión
    </Button>
  );
}
