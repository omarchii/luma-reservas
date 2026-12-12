'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/kit/confirm-dialog';
import { LIGA } from '@/components/kit/renglon-dato';
import { authClient } from '@/lib/auth-client';
import { NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import { almacenDeSesion, olvidarCampana } from '@/lib/panel/campanita';
import { olvidarUltimas } from '@/lib/panel/ultimas-alumnas';
import { SignOutButton } from './account-actions';
import { irAEntrarSinSesion } from '@/lib/panel/sin-sesion';

/**
 * Cuenta › El panel, abajo (`.b5v-ss`, p5-v2.css:21): «Cerrar sesión» aquí o en todos lados (también aquí) y volver a
 * Entrar. En «Ver como» la página no la usa.
 */
export function SessionsCard() {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [closing, setClosing] = useState(false);

  async function closeEverywhere() {
    setClosing(true);
    try {
      const { error } = await authClient.revokeSessions();
      if (error) {
        // La sesión se venció (Better Auth contesta 401): el botón sigue esperando hasta que sale Entrar (bloque 12).
        if (error.status === 401) await irAEntrarSinSesion();
        toast.error(!error.status ? NETWORK_ERROR : error.status === 429 ? TOO_MANY_ATTEMPTS : SERVER_ERROR);
        setClosing(false);
        return;
      }
      olvidarCampana(almacenDeSesion());
      // También cierra aquí: en esta tableta no queda a quién se buscó ni un aviso (como en `useSignOut`).
      olvidarUltimas();
      toast.dismiss();
      // Sin setClosing(false): el botón sigue esperando hasta que cambie la página.
      router.replace('/entrar');
      router.refresh();
    } catch {
      toast.error(NETWORK_ERROR);
      setClosing(false);
    }
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t pt-4 pb-3">
      <SignOutButton />
      <button type="button" className={LIGA} onClick={() => setAsking(true)}>
        Cerrar en todos mis dispositivos
      </button>
      <ConfirmDialog
        open={asking}
        title="¿Cerrar en todos tus dispositivos?"
        body="Vas a tener que entrar de nuevo en cada uno, también en este."
        confirmLabel="Sí, cerrar en todos"
        cancelLabel="No, dejarlo así"
        onConfirm={closeEverywhere}
        onCancel={() => setAsking(false)}
        confirming={closing}
      />
    </div>
  );
}
