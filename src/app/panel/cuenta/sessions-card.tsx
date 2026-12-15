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
import { cn } from '@/lib/utils';

/**
 * Los dos botones (en rem: crecen con la letra), siempre en dos columnas iguales (`minmax(0,1fr)`). Celular: dos mitades
 * con 8. Desde 600, al centro con 10: la rejilla mide lo de su contenido (`w-max`, las dos columnas del ancho del texto más
 * largo), al menos lo del dibujo (`min-w`, con su tope en la tarjeta) y nunca más que la tarjeta (`max-w-full`). Así miden
 * 172 en computadora y 200 o 268 en tableta (268 si caben con la frase entera: contenedor de 546 o más, como a 768); con
 * letra grande crecen los dos igual hasta el texto del más largo; y si la tarjeta es más angosta (a 1024 con el menú
 * abierto, Cuenta va en dos columnas y quedan 298), los dos se encogen igual, como el `minmax(0,172px)` del dibujo.
 */
const REJILLA =
  'grid grid-cols-2 gap-2 ventana:mx-auto ventana:w-max ventana:max-w-full ventana:gap-2.5 ventana:max-lg:min-w-[min(100%,25.625rem)] ventana:max-lg:@min-[34.125rem]/sesion:min-w-[min(100%,34.125rem)] lg:min-w-[min(100%,22.125rem)]';
/** Cada botón: sin partir y sin ancho mínimo, relleno de 6; letra 14 en celular y de 1024 a 1279, 15 en lo demás. */
const BOTON = 'min-w-0 px-1.5 text-sm whitespace-nowrap ventana:text-[0.9375rem] lg:max-xl:text-sm';
/**
 * El ícono de 18 se quita antes que cortar el texto (DESIGN_RULES §6, «Todo se adapta»), cuando «Cerrar en todos» ya no cabe
 * con él: 17.7 de contenedor con letra 14 (celular, y de 1024 a 1279) y 18.7 con letra 15 (tableta y desde 1280), más un
 * poco de holgura. A 390 y a 1024 con el menú abierto, con la letra de siempre, se queda.
 */
const ICONO = '@max-[18.125rem]/sesion:hidden ventana:max-lg:@max-[19rem]/sesion:hidden xl:@max-[19rem]/sesion:hidden';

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
        <SignOutButton className={BOTON} iconClassName={ICONO} />
        {/* Corto en celular, a 600 y en computadora; entero en tableta si cabe. El lector oye siempre la frase entera, que
            empieza con lo que se ve (WCAG 2.5.3). */}
        <Button variant="outline" aria-haspopup="dialog" aria-label="Cerrar en todos mis dispositivos" className={BOTON} onClick={() => setAsking(true)}>
          <MonitorSmartphone aria-hidden className={cn('size-[1.125rem]', ICONO)} />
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
