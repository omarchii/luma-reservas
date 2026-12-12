'use client';

import { WifiOff } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Tropiezo, useReintentar } from '../clases/tropiezo';

/**
 * Si algo de la página tronó. «Intentar de nuevo» vuelve a pedir la pantalla (`retry`, Next 16; como Clases). Next solo
 * quita el error al cambiar de pantalla, no al cambiar `?filtro=`, `&q=` o `&alumna=`: si la persona cambia la dirección,
 * se quita aquí (lo nuevo ya viene leído; si también falla, vuelve a salir). El `Tropiezo` es el de la pantalla de Clases (B2).
 */
export default function ErrorDeAlumnas({ retry, reset }: { error: unknown; retry: () => void; reset: () => void }) {
  const [pendiente, reintentar] = useReintentar(retry);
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
      titulo="No pudimos traer a las alumnas"
      texto="Revisa tu internet y vuelve a intentar."
      accion={
        <Button variant="secondary" loading={pendiente} onClick={reintentar}>
          Intentar de nuevo
        </Button>
      }
    />
  );
}
