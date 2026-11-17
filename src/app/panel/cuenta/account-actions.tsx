'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';
const TOO_MANY = 'Hiciste varios intentos. Espera un minuto y vuelve a intentar.';

export function AccountActions({ email }: { email: string }) {
  const router = useRouter();
  const [resetting, setResetting] = useState(false);
  const [leaving, setLeaving] = useState(false);

  async function changePassword() {
    setResetting(true);
    try {
      const { error } = await authClient.requestPasswordReset({ email, redirectTo: '/poner-contrasena' });
      if (error) {
        toast.error(
          error.status === 429
            ? TOO_MANY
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

  async function signOut() {
    setLeaving(true);
    try {
      const { error } = await authClient.signOut();
      if (error) {
        toast.error(error.status === 429 ? TOO_MANY : NETWORK_ERROR);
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
    <div className="flex flex-col gap-3">
      <Button variant="outline" onClick={changePassword} disabled={resetting || leaving}>
        {resetting ? 'Enviando…' : 'Cambiar mi contraseña'}
      </Button>
      <Button variant="ghost" onClick={signOut} disabled={resetting || leaving}>
        {leaving ? 'Saliendo…' : 'Salir'}
      </Button>
    </div>
  );
}
