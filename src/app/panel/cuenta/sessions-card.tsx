'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/kit/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { authClient } from '@/lib/auth-client';
import { NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import { SignOutButton } from './account-actions';

/**
 * Mi cuenta › Sesión: cuándo entró, "Cerrar sesión" aquí, o cerrar la sesión en todos lados (también aquí) y volver
 * a Entrar. En "Ver como" la página no la usa: muestra solo el texto.
 */
export function SessionsCard({ started, style }: { started: string | null; style?: React.CSSProperties }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [closing, setClosing] = useState(false);

  async function closeEverywhere() {
    setClosing(true);
    try {
      const { error } = await authClient.revokeSessions();
      if (error) {
        toast.error(!error.status ? NETWORK_ERROR : error.status === 429 ? TOO_MANY_ATTEMPTS : SERVER_ERROR);
        setClosing(false);
        return;
      }
      // Sin setClosing(false): el botón sigue esperando hasta que cambie la página.
      router.replace('/entrar');
      router.refresh();
    } catch {
      toast.error(NETWORK_ERROR);
      setClosing(false);
    }
  }

  return (
    <Card variant="sunk" className="rise gap-3.5 px-5 md:px-6 lg:col-span-2 lg:flex-row lg:items-center lg:justify-between" style={style}>
      <div>
        <h2 className="font-sans text-lg font-medium">Sesión</h2>
        <p className="text-muted-foreground">
          {started ? `Entraste ${started} desde este teléfono o computadora.` : 'Para salir del panel en este teléfono o computadora.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <SignOutButton />
        <Button variant="ghost" onClick={() => setAsking(true)}>
          Cerrar en todos mis dispositivos
        </Button>
        <ConfirmDialog
          open={asking}
          title="¿Cerrar tu sesión en todos lados?"
          body="Sales de este teléfono o computadora y de todos los demás. Para volver, entra con tu contraseña."
          confirmLabel="Cerrar en todos"
          onConfirm={closeEverywhere}
          onCancel={() => setAsking(false)}
          confirming={closing}
        />
      </div>
    </Card>
  );
}
