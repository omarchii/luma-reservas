'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { NETWORK_ERROR } from '@/lib/messages';

/** Cierra la sesión de este aparato y regresa al horario sin cuenta. `leaving` mientras espera (para el botón). */
export function useAlumnaSignOut() {
  const [leaving, setLeaving] = useState(false);

  async function signOut() {
    setLeaving(true);
    const { error } = await alumnaAuthClient.signOut().catch(() => ({ error: {} }));
    if (error) {
      toast.error(NETWORK_ERROR);
      setLeaving(false);
      return;
    }
    // Con la página completa: lo que sigue se pinta ya sin su sesión.
    window.location.replace('/');
  }

  return { signOut, leaving };
}
