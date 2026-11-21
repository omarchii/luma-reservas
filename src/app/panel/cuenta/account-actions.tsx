'use client';

import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSignOut } from '@/lib/hooks/use-sign-out';

/** "Cerrar sesión": cierra la sesión en este navegador y lleva a Entrar. */
export function SignOutButton() {
  const { signOut, leaving } = useSignOut();
  return (
    <Button variant="outline" onClick={signOut} loading={leaving} className="self-start">
      {!leaving && <LogOut aria-hidden className="size-4" />}
      Cerrar sesión
    </Button>
  );
}
