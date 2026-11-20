'use client';

import { Lock, LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { NETWORK_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';

/** "Cambiar mi contraseña": manda el correo con el enlace para poner una nueva. */
export function ChangePasswordButton({ email }: { email: string }) {
  const [resetting, setResetting] = useState(false);

  async function changePassword() {
    setResetting(true);
    try {
      const { error } = await authClient.requestPasswordReset({ email, redirectTo: '/poner-contrasena' });
      if (error) {
        toast.error(
          error.status === 429
            ? TOO_MANY_ATTEMPTS
            : error.status
              ? 'No pudimos mandar el correo. Intenta de nuevo en unos minutos.'
              : NETWORK_ERROR,
        );
      } else {
        toast.success('Te mandamos un correo para cambiar tu contraseña.');
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setResetting(false);
    }
  }

  return (
    <Button variant="secondary" onClick={changePassword} loading={resetting} className="self-start border-transparent bg-tint">
      {!resetting && <Lock aria-hidden className="size-4" />}
      Cambiar mi contraseña
    </Button>
  );
}

/** "Salir": cierra la sesión en este navegador y lleva a Entrar. */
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
      Salir
    </Button>
  );
}
