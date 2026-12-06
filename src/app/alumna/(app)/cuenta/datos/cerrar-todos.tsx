'use client';

import { useState } from 'react';
import { setBadge } from '@/components/alumna/avisos/push-cliente';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { authMessage, type AuthError } from '@/lib/alumna/auth-messages';

/**
 * Mis datos › «Cerrar en todos mis dispositivos» (`.f2-ct`): no pregunta. Cierra todas sus sesiones, esta también, y
 * la manda a Entrar con `replace` (como «Cerrar sesión»: «atrás» no regresa a la cuenta).
 */
export function CerrarTodos() {
  const [cerrando, setCerrando] = useState(false);
  const [falla, setFalla] = useState<{ red: boolean; texto: string } | null>(null);

  async function cerrar() {
    if (cerrando) return;
    setCerrando(true);
    setFalla(null);
    const { error } = await alumnaAuthClient.revokeSessions().catch((): { error: AuthError } => ({ error: {} }));
    if (error) {
      setCerrando(false);
      setFalla({ red: !error.status, texto: authMessage(error) });
      return;
    }
    setBadge(0);
    window.location.replace('/entrar');
  }

  return (
    // `.f2-ct`: 10 px del botón al texto, al centro; en computadora a la izquierda y el botón a su ancho. Con error,
    // 16 arriba y abajo de él (H15): 8 del `gap` más 8 de su `my-2`, y el texto sin sus 2 de más.
    <div className="flex flex-col gap-2 text-center lg:items-start lg:text-left">
      <AButton variant="outline" block className="lg:w-auto" onClick={cerrar} loading={cerrando} failed={!!falla} aria-describedby={falla ? 'cerrar-falla' : undefined}>
        {cerrando ? 'Cerrando…' : 'Cerrar en todos mis dispositivos'}
      </AButton>
      {falla?.red ? <ASinInternet id="cerrar-falla" /> : falla ? <AButtonError id="cerrar-falla">{falla.texto}</AButtonError> : null}
      {/* Se decide por el ancho con CSS (no con useDesktop): el servidor ya pinta la palabra que va. */}
      <p className="mt-0.5 text-sm leading-[1.45] text-(--a-txt2) [[role=alert]+&]:mt-0">
        También cierra la sesión en <span className="lg:hidden">este celular</span>
        <span className="hidden lg:inline">esta computadora</span>: vas a entrar otra vez con tu correo.
      </p>
    </div>
  );
}
