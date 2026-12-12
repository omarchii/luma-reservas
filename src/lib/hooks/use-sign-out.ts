'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { authClient } from '@/lib/auth-client';
import { almacenDeSesion, olvidarCampana } from '@/lib/panel/campanita';
import { olvidarUltimas } from '@/lib/panel/ultimas-alumnas';
import { NETWORK_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';

/** Cierra la sesión en este navegador y lleva a Entrar. `leaving` mientras espera (para el botón). */
export function useSignOut() {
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
      // El siguiente «entrar» en esta pestaña vuelve a mecer la campanita (D-48).
      olvidarCampana(almacenDeSesion());
      // La tableta de recepción la usan varias personas: quien entra después no ve a quién se buscó.
      olvidarUltimas();
      // Ni lee un aviso de los que se quedan hasta cerrarlos («… la invitación no salió.»).
      toast.dismiss();
      router.replace('/entrar');
      router.refresh();
    } catch {
      toast.error(NETWORK_ERROR);
      setLeaving(false);
    }
  }

  return { signOut, leaving };
}
