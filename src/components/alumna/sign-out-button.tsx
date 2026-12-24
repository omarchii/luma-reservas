'use client';

import { LogOut } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';

/** «Cerrar sesión» de Tu cuenta: botón de contorno a lo ancho. */
export function SignOutButton() {
  const { signOut, leaving, failed, message } = useAlumnaSignOut();
  return (
    // Un formulario y no `onClick`: un toque antes de que React tome la página no se pierde; React lo guarda y lo repite al
    // tomarla. La acción no regresa la promesa: si React la esperara, «Saliendo…» no saldría hasta el final.
    <form action={() => void signOut()} className="flex flex-col gap-2">
      <AButton type="submit" variant="outline" block className="[&_svg]:size-4" loading={leaving} failed={!!failed} aria-describedby={failed ? 'salir-falla' : undefined}>
        <LogOut aria-hidden strokeWidth={1.6} />
        {leaving ? 'Saliendo…' : 'Cerrar sesión'}
      </AButton>
      {failed === 'red' ? <ASinInternet id="salir-falla" /> : null}
      {failed === 'servidor' ? <AButtonError id="salir-falla">{message}</AButtonError> : null}
    </form>
  );
}
