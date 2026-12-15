'use client';

import { MonitorSmartphone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/kit/confirm-dialog';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import { almacenDeSesion, olvidarCampana } from '@/lib/panel/campanita';
import { olvidarUltimas } from '@/lib/panel/ultimas-alumnas';
import { SignOutButton } from './account-actions';
import { irAEntrarSinSesion } from '@/lib/panel/sin-sesion';

/**
 * Los dos botones (en rem: crecen con la letra). Celular: dos mitades con 8. Desde 600, al centro con 10 y la rejilla del
 * ancho de su contenido (`w-max`), con columnas `minmax(<ancho>,1fr)`: miden lo del dibujo y, si el más largo no cabe (letra
 * grande), crecen los dos igual hasta él, sin pasar de la tarjeta. Tableta: 200 (a 600) o 268 si caben con la frase entera
 * (contenedor de 546 o más, como a 768); computadora, 172.
 */
const REJILLA =
  'grid grid-cols-2 gap-2 ventana:mx-auto ventana:w-max ventana:max-w-full ventana:gap-2.5 ventana:max-lg:grid-cols-[repeat(2,minmax(12.5rem,1fr))] ventana:max-lg:@min-[34.125rem]/sesion:grid-cols-[repeat(2,minmax(16.75rem,1fr))] lg:grid-cols-[repeat(2,minmax(10.75rem,1fr))]';
/** Cada botón: sin partir y sin ancho mínimo, relleno de 6; letra 14 en celular y de 1024 a 1279, 15 en lo demás. */
const BOTON = 'min-w-0 px-1.5 text-sm whitespace-nowrap ventana:text-[0.9375rem] lg:max-xl:text-sm';

/**
 * Cuenta › El panel, abajo (`.b5v-ss`, p5-v2.css:21; crítica 1, F7): «Cerrar sesión» y «Cerrar en todos mis dispositivos»,
 * dos botones iguales lado a lado (`.c1b-ss` y `.c1c-ss`, c1-b.css:111-113 y c1-c.css:31-35). La línea de arriba va de lado
 * a lado; los botones, al centro desde 600. En «Ver como» la página no la usa.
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
    <div className="@container/sesion mt-1.5 border-t pt-4 pb-3">
      <div className={REJILLA}>
        <SignOutButton className={BOTON} />
        {/* Corto en celular, a 600 y en computadora; entero en tableta si cabe. El lector oye siempre la frase entera, que
            empieza con lo que se ve (WCAG 2.5.3). */}
        <Button variant="outline" aria-haspopup="dialog" aria-label="Cerrar en todos mis dispositivos" className={BOTON} onClick={() => setAsking(true)}>
          <MonitorSmartphone aria-hidden className="size-[1.125rem]" />
          <span>
            Cerrar en todos<span className="hidden ventana:max-lg:@min-[34.125rem]/sesion:inline"> mis dispositivos</span>
          </span>
        </Button>
      </div>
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
