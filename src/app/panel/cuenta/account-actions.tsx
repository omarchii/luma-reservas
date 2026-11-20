'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { NETWORK_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';

/** "Cerrar sesión": cierra la sesión en este navegador y lleva a Entrar. */
export function SignOutButton() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  async function signOut() {
    setLeaving(true);
    try {
      const { error } = await authClient.signOut();
      if (error) {
        toast.error(error.status === 429 ? TOO_MANY_ATTEMPTS : NETWORK_ERROR);
        setLeaving(false);
        return;
      }
      router.replace('/entrar');
      router.refresh();
    } catch {
      toast.error(NETWORK_ERROR);
      setLeaving(false);
    }
  }

  return (
    <Button variant="outline" onClick={signOut} loading={leaving} className="self-start">
      {!leaving && <LogOut aria-hidden className="size-4" />}
      Cerrar sesión
    </Button>
  );
}
