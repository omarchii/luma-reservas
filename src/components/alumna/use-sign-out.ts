'use client';

import { useRef, useState } from 'react';
import { setBadge } from '@/components/alumna/avisos/push-cliente';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { authMessage, type AuthError } from '@/lib/alumna/auth-messages';
import { BORRADOR_PAUSA } from '@/lib/alumna/calendario-pausa';

/** Cierra la sesión de este aparato y regresa al horario sin cuenta. `leaving` mientras espera (para el botón). */
export function useAlumnaSignOut() {
  const [message, setMessage] = useState('');
  const [leaving, setLeaving] = useState(false);
  /** Lo mismo que `leaving`, sin esperar a pintar: los toques de antes de que React tome la página se repiten seguidos. */
  const saliendo = useRef(false);
  /** Salir falló: sin internet ('red') o con respuesta del servidor ('servidor'). El botón queda marcado y su aviso va abajo. */
  const [failed, setFailed] = useState<'red' | 'servidor' | null>(null);

  async function signOut() {
    // Un segundo toque mientras espera no hace nada (los botones usan aria-disabled, que no bloquea el clic).
    if (saliendo.current) return;
    saliendo.current = true;
    setLeaving(true);
    setFailed(null);
    const { error } = await alumnaAuthClient.signOut().catch((): { error: AuthError } => ({ error: {} }));
    if (error) {
      setFailed(error.status ? 'servidor' : 'red');
      setMessage(authMessage(error));
      saliendo.current = false;
      setLeaving(false);
      return;
    }
    // Sin sesión no hay avisos que contar. El aparato se borra solo en el servidor, con la sesión (lectura 5).
    setBadge(0);
    // Lo que Congelar recordaba (la nota puede ser de salud) no se queda en el aparato.
    try {
      sessionStorage.removeItem(BORRADOR_PAUSA);
    } catch {
      // Sin almacenamiento no hay nada guardado.
    }
    // `replace` y no `push`: con «Atrás» no debe regresar a la pantalla de cuando tenía sesión. Además carga la página completa.
    window.location.replace('/');
  }

  return { signOut, leaving, failed, message };
}
