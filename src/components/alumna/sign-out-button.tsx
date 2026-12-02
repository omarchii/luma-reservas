'use client';

import { LogOut, WifiOff } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';

/** «Cerrar sesión» de Tu cuenta: botón de contorno a lo ancho. */
export function SignOutButton() {
  const { signOut, leaving, failed } = useAlumnaSignOut();
  return (
    <div className="flex flex-col gap-2">
      <AButton variant="outline" block loading={leaving} failed={failed} onClick={signOut} aria-describedby={failed ? 'salir-falla' : undefined}>
        <LogOut aria-hidden strokeWidth={1.6} />
        {leaving ? 'Saliendo…' : 'Cerrar sesión'}
      </AButton>
      {failed ? (
        <AButtonError id="salir-falla" icon={WifiOff}>
          {ALUMNA_NETWORK_ERROR}
        </AButtonError>
      ) : null}
    </div>
  );
}
