'use client';

import { WifiOff } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Tropiezo } from './tropiezo';

/**
 * Cuando ni la ventana de días se pudo leer. «Intentar de nuevo» vuelve a pedir la pantalla (`retry`, Next 16). El menú
 * sigue ahí y, si la dirección traía una clase, también la ✕ o «dónde estás» (la hija provisional), que llevan al día.
 * Next solo quita el error al cambiar de pantalla, no al cambiar `?dia=`: si la persona va a otro día, se quita aquí (lo
 * nuevo ya viene leído; si también falla, vuelve a salir).
 */
export default function ErrorDeClases({ retry, reset }: { error: unknown; retry: () => void; reset: () => void }) {
  const [pendiente, empezar] = useTransition();
  const busqueda = useSearchParams().toString();
  const conEsta = useRef(busqueda);
  useEffect(() => {
    if (conEsta.current === busqueda) return;
    conEsta.current = busqueda;
    reset();
  }, [busqueda, reset]);
  return (
    <Tropiezo
      alerta
      icono={<WifiOff aria-hidden />}
      titulo="No pudimos cargar las clases"
      texto="Revisa tu internet y vuelve a intentar."
      accion={
        <Button variant="secondary" loading={pendiente} onClick={() => empezar(() => retry())}>
          Intentar de nuevo
        </Button>
      }
    />
  );
}
