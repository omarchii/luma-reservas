'use client';

import { useState } from 'react';
import { setBadge } from '@/components/alumna/avisos/push-cliente';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';

/** Cierra la sesión de este aparato y regresa al horario sin cuenta. `leaving` mientras espera (para el botón). */
export function useAlumnaSignOut() {
  const [leaving, setLeaving] = useState(false);
  /** Salir falló sin internet: el botón queda marcado y su aviso va abajo. */
  const [failed, setFailed] = useState(false);

  async function signOut() {
    // Un segundo toque mientras espera no hace nada (los botones usan aria-disabled, que no bloquea el clic).
    if (leaving) return;
    setLeaving(true);
    setFailed(false);
    const { error } = await alumnaAuthClient.signOut().catch(() => ({ error: {} }));
    if (error) {
      setFailed(true);
      setLeaving(false);
      return;
    }
    // Sin sesión no hay avisos que contar. El aparato se borra solo en el servidor, con la sesión (lectura 5).
    setBadge(0);
    // `replace` y no `push`: con «Atrás» no debe regresar a la pantalla de cuando tenía sesión. Además carga la página completa.
    window.location.replace('/');
  }

  return { signOut, leaving, failed };
}
