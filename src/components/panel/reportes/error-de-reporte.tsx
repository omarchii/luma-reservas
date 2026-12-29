'use client';

import { WifiOff } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Tropiezo, useReintentar } from '@/app/panel/clases/tropiezo';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { Button } from '@/components/ui/button';
import { CabezaReporte } from './cabeza';

/**
 * No se pudo cargar una pantalla de Reportes (`noCargo`, rep-r-3.js): la cabeza sola y el tropiezo del panel con su botón. Lo
 * pinta el `error.tsx` de cada una. Next no quita el error al cambiar `?mes=` y los demás: se quita aquí (Atrás regresa al
 * periodo anterior y ese sí pudo cargar).
 */
export function ErrorDeReporte({ titulo, portada, retry, reset }: { titulo: string; portada?: boolean; retry: () => void; reset: () => void }) {
  const [pendiente, reintentar] = useReintentar(retry);
  const busqueda = useSearchParams().toString();
  const conEsta = useRef(busqueda);
  useEffect(() => {
    if (conEsta.current === busqueda) return;
    conEsta.current = busqueda;
    reset();
  }, [busqueda, reset]);
  return (
    <AnchoPagina className="flex flex-col gap-6">
      <CabezaReporte titulo={titulo} portada={portada} />
      <Tropiezo
        alerta
        className="leading-[1.4]"
        icono={<WifiOff aria-hidden />}
        titulo="No pudimos cargar los reportes"
        texto="Revisa tu internet y vuelve a intentar."
        accion={
          <Button variant="secondary" loading={pendiente} onClick={reintentar}>
            Intentar de nuevo
          </Button>
        }
      />
    </AnchoPagina>
  );
}
