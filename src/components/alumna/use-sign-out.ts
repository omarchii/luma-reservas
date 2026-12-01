'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { NETWORK_ERROR } from '@/lib/messages';

/** Cierra la sesión de este aparato y regresa al horario sin cuenta. `leaving` mientras espera (para el botón). */
export function useAlumnaSignOut() {
  const [leaving, setLeaving] = useState(false);

  async function signOut() {
    // Un segundo toque mientras espera no hace nada (los botones usan aria-disabled, que no bloquea el clic).
    if (leaving) return;
    setLeaving(true);
    const { error } = await alumnaAuthClient.signOut().catch(() => ({ error: {} }));
    if (error) {
      toast.error(NETWORK_ERROR);
      setLeaving(false);
      return;
    }
    // `replace` y no `push`: con «Atrás» no debe regresar a la pantalla de cuando tenía sesión. Además carga la página completa.
    window.location.replace('/');
  }

  return { signOut, leaving };
}
